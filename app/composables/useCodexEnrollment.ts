import {
  type DeviceAuthorizationDecision,
  DeviceAuthorizationState,
  type DeviceAuthorizationView,
} from '~/types/codex-device'
import { CodexEnrollmentIntentState } from '~/types/codex-enrollment'
import { CodexHostStatus } from '~/types/codex-host'
import { buildCodexTasksRoute } from '~/types/routes'
import { getCodexHostCompatibilityMessage } from '~/utils/codex-host-compatibility'
import { getDisplayError, normalizeApiError } from '~/utils/errors'

const VERIFY_DEVICE_PATH = '/codex/verify-device'
const POLL_TIMEOUT_MS = 300_000
const retryable = (error: unknown) =>
  [0, 408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524].includes(
    normalizeApiError(error).statusCode,
  )

// Only a local navigation action can request a protocol launch, never a URL parameter.
export const openCodexEnrollment = (mode: 'local' | 'code') =>
  navigateTo({
    path: VERIFY_DEVICE_PATH,
    state: { launchCodexAgent: mode === 'local' },
  })

const waitForNextPoll = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = setTimeout(finish, 1_000)
    signal.addEventListener('abort', finish, { once: true })
  })

export const useCodexEnrollment = () => {
  const route = useRoute()
  const devicesStore = useCodexDevicesStore()
  const sessionStore = useCodexSessionStore()
  const enrollmentClient = new CodexEnrollmentClient()
  const userCode = ref(
    typeof route.query.user_code === 'string' ? route.query.user_code : '',
  )
  const normalizedCode = computed(() =>
    userCode.value
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, '')
      .replace(/^([A-Z0-9]{4})([A-Z0-9]{4})$/, '$1-$2'),
  )
  const validCode = computed(() =>
    /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedCode.value),
  )
  const browserOrigin = ref('')
  const fallbackVerificationUrl = computed(() => {
    if (!browserOrigin.value || !validCode.value) return ''
    const url = new URL(VERIFY_DEVICE_PATH, browserOrigin.value)
    url.searchParams.set('user_code', normalizedCode.value)
    return url.toString()
  })

  const showManualFallback = ref(!route.query.intent_id)
  const flowError = ref('')
  const busy = ref(false)
  const launching = ref(false)
  const targetHostId = ref<string | null>(null)
  const targetHost = computed(() =>
    devicesStore.hosts.find((host) => host.host_id === targetHostId.value),
  )
  const verification = computed(() => devicesStore.verification)
  let active = new AbortController()
  let launch: { id: string; uri: string; expires: number } | null = null

  const reset = () => {
    active.abort()
    active = new AbortController()
    devicesStore.clearVerification()
    targetHostId.value = null
    flowError.value = ''
    busy.value = false
    launching.value = false
  }

  const run = async (operation: (signal: AbortSignal) => Promise<void>) => {
    if (busy.value) return
    const { signal } = active
    busy.value = true
    flowError.value = ''
    try {
      await operation(signal)
    } catch (error) {
      if (!signal.aborted)
        flowError.value =
          devicesStore.errorLabel() || getDisplayError(error).description
    } finally {
      if (!signal.aborted) busy.value = false
    }
  }

  const poll = async (
    signal: AbortSignal,
    step: () => Promise<boolean>,
    timeoutLabel: () => string,
  ) => {
    const deadline = Date.now() + POLL_TIMEOUT_MS
    let interrupted = false
    while (!signal.aborted && Date.now() < deadline) {
      try {
        if (await step()) return
        if (signal.aborted) return
        interrupted = false
        flowError.value = ''
      } catch (error) {
        if (signal.aborted) return
        if (!retryable(error)) throw error
        interrupted = true
        flowError.value = '网络暂时中断，正在重试。'
      }
      await waitForNextPoll(signal)
    }
    if (!signal.aborted)
      flowError.value = interrupted
        ? '连接超时，请检查网络后重试。'
        : timeoutLabel()
  }

  const connectHost = async (hostId: string, signal: AbortSignal) => {
    targetHostId.value = hostId
    launch = null
    let activated = false
    await poll(
      signal,
      async () => {
        // Activation already fetches the host, workspaces and initial selection.
        const refresh = activated
        if (refresh) await sessionStore.loadHosts()
        else {
          await sessionStore.selectHost(hostId)
          activated = true
        }
        signal.throwIfAborted()
        if (sessionStore.selectedHostId !== hostId) {
          flowError.value = '当前电脑已切换，请重新选择要连接的电脑。'
          return true
        }
        const host = targetHost.value
        if (host?.status === CodexHostStatus.Revoked) {
          flowError.value = '这台电脑的授权已撤销，请重新连接并授权。'
          return true
        }
        if (
          host?.connected &&
          host.doctor.issue_codes.includes('cli_not_found')
        ) {
          flowError.value =
            '电脑已连接，但未找到 Codex。请安装最新版 Codex CLI 后重试。'
          return true
        }
        if (
          host?.connected &&
          host.doctor.issue_codes.includes('app_server_start_failed')
        ) {
          flowError.value =
            '电脑已连接，但 Codex 未能启动。请查看连接助手诊断。'
          return true
        }
        if (host?.status === CodexHostStatus.Incompatible) {
          flowError.value =
            getCodexHostCompatibilityMessage(host.compatibility) ??
            '电脑已连接，执行尚未就绪。请查看连接助手诊断。'
          return true
        }
        if (host?.status !== CodexHostStatus.Online) return false
        if (refresh) await sessionStore.loadWorkspaces()
        signal.throwIfAborted()
        if (sessionStore.selectedHostId !== hostId) {
          flowError.value = '当前电脑已切换，请重新选择要连接的电脑。'
          return true
        }
        const workspace = sessionStore.selectedWorkspace?.enabled
          ? sessionStore.selectedWorkspace
          : sessionStore.workspaces.find((item) => item.enabled)
        if (!workspace) return false
        if (!sessionStore.restoreWorkspace(workspace.workspace_id)) return false
        flowError.value = ''
        await navigateTo(
          buildCodexTasksRoute({ hostId, workspaceId: workspace.workspace_id }),
          { replace: true },
        )
        return true
      },
      () =>
        targetHost.value?.status === CodexHostStatus.Online
          ? '电脑已上线，但尚未同步项目。请在本机确认项目目录。'
          : '电脑尚未上线。请检查本机助手和网络，无需重新绑定。',
    )
  }

  const resumeAuthorization = async (
    view: DeviceAuthorizationView,
    signal: AbortSignal,
  ) => {
    if (view.state === DeviceAuthorizationState.Approving) {
      await poll(
        signal,
        async () => {
          view = await devicesStore.readAuthorization(view.userCode, signal)
          return view.state !== DeviceAuthorizationState.Approving
        },
        () => '设备授权仍在处理中，请稍后继续。',
      )
    }
    if (signal.aborted || view.state !== DeviceAuthorizationState.Approved)
      return
    if (view.hostId) await connectHost(view.hostId, signal)
    else flowError.value = '授权已批准，等待电脑信息同步。'
  }

  const readAuthorization = () =>
    run(async (signal) => {
      if (!validCode.value) {
        flowError.value = '请输入完整的 8 位用户代码。'
        return
      }
      const view = await devicesStore.readAuthorization(
        normalizedCode.value,
        signal,
      )
      await resumeAuthorization(view, signal)
    })

  const decide = (decision: DeviceAuthorizationDecision) =>
    run(async (signal) => {
      let view: DeviceAuthorizationView
      try {
        view = await devicesStore.decideAuthorization(decision, signal)
      } catch (error) {
        const previous = verification.value
        if (
          signal.aborted ||
          !previous ||
          (!retryable(error) && normalizeApiError(error).statusCode !== 409)
        )
          throw error
        // A missing response is not a failed decision. Check that same code before offering a retry.
        view = await devicesStore.readAuthorization(previous.userCode, signal)
        if (view.state === DeviceAuthorizationState.PendingUser) throw error
      }
      await resumeAuthorization(view, signal)
    })

  const pollIntent = async (id: string, signal: AbortSignal) => {
    let hostId: string | null = null
    await poll(
      signal,
      async () => {
        const { detail } = await enrollmentClient.read(id, signal)
        signal.throwIfAborted()
        if ('host_id' in detail && detail.host_id) {
          hostId = detail.host_id
          return true
        }
        if (
          detail.state === CodexEnrollmentIntentState.Consumed &&
          detail.authorization &&
          detail.user_code
        ) {
          launch = null
          userCode.value = detail.user_code
          devicesStore.setVerification(detail.user_code, detail.authorization)
          return true
        }
        if (Date.now() < Date.parse(detail.expires_at)) return false
        launch = null
        flowError.value = '连接请求已过期，请重新连接。'
        return true
      },
      () => '未收到本机助手的响应。可重新打开助手或使用用户代码。',
    )
    if (signal.aborted || (!hostId && !verification.value)) return
    flowError.value = ''
    if (hostId) await connectHost(hostId, signal)
    else if (verification.value)
      await resumeAuthorization(verification.value, signal)
  }

  const useCode = () => {
    reset()
    launch = null
    userCode.value = ''
    showManualFallback.value = true
    return navigateTo({ path: VERIFY_DEVICE_PATH }, { replace: true })
  }

  const continueConnection = () => {
    if (launching.value || devicesStore.loading) return
    reset()
    showManualFallback.value = false
    return run(async (signal) => {
      launching.value = true
      try {
        if (!launch || Date.now() >= launch.expires) {
          const { header, detail } = await enrollmentClient.create(signal)
          signal.throwIfAborted()
          if (!('launch_uri' in detail)) {
            flowError.value = '连接请求未签发，请重试。'
            return
          }
          launch = {
            id: header.intent_id,
            uri: detail.launch_uri,
            expires: Date.parse(detail.expires_at),
          }
          await navigateTo(
            {
              path: VERIFY_DEVICE_PATH,
              query: { intent_id: launch.id },
              state: { launchCodexAgent: false },
            },
            { replace: true },
          )
          signal.throwIfAborted()
        }
        window.location.assign(launch.uri)
      } finally {
        if (!signal.aborted) launching.value = false
      }
      await pollIntent(launch.id, signal)
    })
  }

  const retryHost = () =>
    run(async (signal) => {
      if (targetHostId.value) await connectHost(targetHostId.value, signal)
    })

  onMounted(() => {
    devicesStore.clearVerification()
    browserOrigin.value = window.location.origin
    const id = route.query.intent_id
    if (typeof id === 'string' && id)
      return run((signal) => pollIntent(id, signal))
    if (userCode.value.trim()) return readAuthorization()
    if (window.history.state?.launchCodexAgent) return continueConnection()
  })

  onBeforeUnmount(() => {
    active.abort()
    devicesStore.clearVerification()
  })

  return {
    devicesStore,
    verification,
    userCode,
    validCode,
    showManualFallback,
    flowError,
    busy,
    launching,
    fallbackVerificationUrl,
    targetHostId,
    targetHost,
    readAuthorization,
    decide,
    continueConnection,
    useCode,
    retryHost,
  }
}
