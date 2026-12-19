<template>
  <section
    class="codex-page mx-auto grid h-full w-full min-w-0 max-w-4xl grid-cols-1 gap-6 overflow-y-auto p-4 sm:p-6"
  >
    <CodexMobilePageHeader title="电脑与通知设置" />
    <header
      class="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <h1 class="m-0 hidden text-xl font-semibold md:block">
          电脑与通知设置
        </h1>
        <p class="mt-0 mb-0 text-sm text-ink-muted md:mt-1">
          {{ activeHostCount }} 台已连接，{{
            devicesStore.hosts.length
          }}
          台已登记
        </p>
      </div>
      <!-- C06: 仅在首次无电脑时将连接与下载入口放在首屏顶部 -->
      <div
        v-if="!hasRegisteredHosts && !devicesStore.loading"
        class="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <BaseButton @click="openCodexEnrollment('local')">
          <Plus class="size-4" aria-hidden="true" />
          连接我的电脑
        </BaseButton>
        <CodexAgentDownload :hosts="devicesStore.hosts" />
        <BaseButton variant="ghost" @click="openCodexEnrollment('code')">
          <KeyRound class="size-4" aria-hidden="true" />
          使用用户代码
        </BaseButton>
      </div>
    </header>

    <AppAlert
      v-if="devicesStore.errorLabel()"
      variant="danger"
      title="电脑请求失败"
      :description="devicesStore.errorLabel() || ''"
    />
    <AppAlert
      v-if="connectError"
      variant="warning"
      title="电脑连接未完成"
      :description="connectError"
    />

    <!-- C06: 已有已登记电脑时，首屏优先展示当前电脑、可执行状态与“进入工作台” -->
    <section class="grid gap-3" aria-label="已登记电脑">
      <div
        class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface"
        aria-live="polite"
      >
        <div
          v-if="devicesStore.loading && !devicesStore.hosts.length"
          class="p-5"
        >
          <BaseLoading label="正在读取电脑" />
        </div>
        <div
          v-else-if="
            !devicesStore.hosts.length &&
            !devicesStore.errorLabel() &&
            !connectError
          "
          class="grid justify-items-center gap-3 px-5 py-10 text-center"
        >
          <Laptop class="size-7 text-ink-muted" aria-hidden="true" />
          <p class="m-0 text-sm font-medium">尚未登记电脑</p>
          <p class="m-0 text-xs text-ink-muted">
            请使用上方入口下载连接助手并完成本机授权。
          </p>
        </div>

        <article
          v-for="host in orderedHosts"
          :key="host.host_id"
          class="grid min-w-0 gap-3.5 px-4 py-4"
        >
          <div
            class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"
          >
            <div class="flex min-w-0 items-start gap-3">
              <span
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-muted text-ink-muted"
              >
                <Laptop class="size-5" aria-hidden="true" />
              </span>
              <div class="min-w-0">
                <div class="flex min-w-0 flex-wrap items-center gap-2">
                  <h2 class="m-0 truncate text-sm font-semibold text-ink">
                    {{ host.display_name }}
                  </h2>
                  <BaseBadge
                    v-if="host.host_id === sessionStore.selectedHostId"
                    tone="primary"
                  >
                    当前电脑
                  </BaseBadge>
                  <BaseBadge :tone="statusTone(host)">
                    {{
                      executionIssue(host) &&
                      host.status === CodexHostStatus.Online
                        ? '执行未就绪'
                        : host.status === CodexHostStatus.Online
                          ? '在线 · 可执行'
                          : formatCodexHostStatusLabel(
                              host.status,
                              host.connected,
                            )
                    }}
                  </BaseBadge>
                  <BaseBadge
                    v-if="host.compatibility.state !== 'unknown'"
                    :tone="compatibilityTone(host.compatibility.state)"
                  >
                    {{ compatibilityLabel(host.compatibility.state) }}
                  </BaseBadge>
                </div>

                <p class="mt-1 mb-0 break-words text-xs text-ink-muted">
                  {{ host.platform }} · 助手
                  {{ host.agent_version || '未上报' }}
                  <template v-if="host.codex_version">
                    · Codex {{ host.codex_version }}
                  </template>
                  <template
                    v-if="host.update.state === CodexHostUpdateState.Available"
                  >
                    · 助手可更新 {{ host.update.target_version }}
                  </template>
                  <template
                    v-else-if="
                      host.update.state === CodexHostUpdateState.Updating
                    "
                  >
                    · 助手更新中
                  </template>
                  <template
                    v-else-if="
                      host.update.state === CodexHostUpdateState.Failed
                    "
                  >
                    · 助手更新失败
                  </template>
                </p>

                <!-- C06: 在线但执行未就绪时明确说明原因 -->
                <p
                  v-if="executionIssue(host)"
                  class="mt-1.5 mb-0 text-xs text-warning"
                >
                  {{ executionIssue(host) }}
                </p>
              </div>
            </div>

            <!-- C06: “进入工作台”作为主操作独立展示，撤销移入独立管理菜单不相邻 -->
            <div class="flex shrink-0 items-center justify-end gap-2">
              <BaseButton
                size="sm"
                :variant="canUseComputer(host) ? 'primary' : 'secondary'"
                :loading="activatingHostId === host.host_id"
                :disabled="
                  Boolean(activatingHostId) ||
                  host.status === CodexHostStatus.Revoked
                "
                @click="activateComputer(host)"
              >
                {{ canUseComputer(host) ? '进入工作台' : '查看这台电脑' }}
              </BaseButton>
            </div>
          </div>

          <div
            class="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs"
          >
            <details class="min-w-0 text-ink-muted">
              <summary
                class="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 hover:text-ink"
              >
                诊断信息
              </summary>
              <div
                class="mt-1.5 grid gap-1 break-all font-mono text-[0.6875rem]"
              >
                <span>host_id: {{ host.host_id }}</span>
                <span v-if="host.agent_protocol_version">
                  protocol: {{ host.agent_protocol_version }}
                </span>
                <span v-if="host.doctor.issue_codes.length">
                  doctor: {{ host.doctor.issue_codes.join('、') }}
                </span>
                <span v-else>doctor: {{ host.doctor.state }}</span>
              </div>
            </details>

            <details
              v-if="host.status !== CodexHostStatus.Revoked"
              class="text-ink-muted"
            >
              <summary
                class="inline-flex min-h-11 cursor-pointer items-center px-2 hover:text-ink"
              >
                管理电脑
              </summary>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  class="inline-flex min-h-9 items-center gap-1 rounded-md px-2.5 text-xs text-ink-muted hover:bg-surface-muted hover:text-ink"
                  @click="openRenameDialog(host)"
                >
                  <Pencil class="size-3.5" aria-hidden="true" />
                  重命名
                </button>
                <button
                  type="button"
                  class="inline-flex min-h-9 items-center gap-1 rounded-md px-2.5 text-xs text-danger hover:bg-danger-soft"
                  @click="openRevokeDialog(host)"
                >
                  <ShieldOff class="size-3.5" aria-hidden="true" />
                  撤销授权
                </button>
              </div>
            </details>
          </div>
        </article>
      </div>
    </section>

    <!-- C06: 已连接电脑后，将新增电脑集中在“连接另一台电脑”折叠区块 -->
    <details
      v-if="hasRegisteredHosts"
      class="rounded-xl border border-line bg-surface p-4"
    >
      <summary
        class="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-ink"
      >
        <span class="inline-flex items-center gap-2">
          <Plus class="size-4 text-ink-muted" aria-hidden="true" />
          连接另一台电脑
        </span>
        <span class="text-xs font-normal text-ink-muted"
          >下载助手或输入用户代码</span
        >
      </summary>
      <div
        class="mt-3 flex min-w-0 flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <BaseButton variant="secondary" @click="openCodexEnrollment('local')">
          <Plus class="size-4" aria-hidden="true" />
          连接另一台电脑
        </BaseButton>
        <CodexAgentDownload :hosts="devicesStore.hosts" />
        <BaseButton variant="ghost" @click="openCodexEnrollment('code')">
          <KeyRound class="size-4" aria-hidden="true" />
          使用用户代码
        </BaseButton>
      </div>
    </details>

    <!-- C06: 浏览器实时连接保留核心状态，事件流代次等技术字段收进诊断 -->
    <section class="grid gap-3 border-t border-line pt-5">
      <h2 class="m-0 text-base font-semibold">连接状态</h2>
      <div class="rounded-xl border border-line bg-surface">
        <div class="flex items-center justify-between gap-4 px-4 py-3.5">
          <span class="flex items-center gap-2.5 text-sm">
            <Radio class="size-4 text-ink-muted" aria-hidden="true" />
            浏览器实时连接
          </span>
          <strong class="text-sm font-medium">{{ realtimeStatusLabel }}</strong>
        </div>
        <details
          class="border-t border-line px-4 py-2.5 text-xs text-ink-muted"
        >
          <summary
            class="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 hover:text-ink"
          >
            <RefreshCw class="size-3.5" aria-hidden="true" />
            连接诊断详情
          </summary>
          <dl class="m-0 mt-2 grid gap-1.5 font-mono text-[0.6875rem]">
            <div class="flex justify-between gap-4">
              <dt>事件流代次</dt>
              <dd class="m-0 truncate">
                {{ realtimeStore.streamEpoch || '尚未连接' }}
              </dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt>重连次数</dt>
              <dd class="m-0">{{ realtimeStore.reconnectAttempt }}</dd>
            </div>
            <div
              v-if="realtimeStore.lastClose"
              class="flex justify-between gap-4"
            >
              <dt>最近断开代码</dt>
              <dd class="m-0">{{ realtimeStore.lastClose.code }}</dd>
            </div>
          </dl>
        </details>
      </div>
    </section>

    <!-- C08: 将“审批中心”与“系统通知”清晰分开命名，明示页面保持打开条件，权限拒绝给指引且不反复弹窗 -->
    <section class="grid gap-3 border-t border-line pt-5">
      <h2 class="m-0 text-base font-semibold">审批中心与系统通知</h2>
      <div
        class="divide-y divide-line rounded-xl border border-line bg-surface"
      >
        <div
          v-if="authStore.canScope(AuthScope.CodexApprove)"
          class="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
        >
          <div class="min-w-0">
            <p class="m-0 text-sm font-medium text-ink">审批中心</p>
            <p class="mt-0.5 mb-0 text-xs text-ink-muted">
              无需开启浏览器系统通知，随时可在审批中心查看并处理挂起请求。
            </p>
          </div>
          <NuxtLink
            :to="CODEX_APPROVALS_ROUTE"
            class="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink no-underline hover:bg-surface-muted"
          >
            前往审批中心
          </NuxtLink>
        </div>

        <div class="grid gap-2 px-4 py-3.5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="m-0 text-sm font-medium text-ink">
                系统通知（浏览器提醒）
              </p>
              <p class="mt-0.5 mb-0 text-xs text-ink-muted">
                仅在 Remote
                网页保持打开时通过浏览器提醒新审批或任务结果；关闭网页后不会推送。
              </p>
            </div>
            <BaseButton
              size="sm"
              variant="secondary"
              :loading="notificationChecking"
              :disabled="notificationPermission === 'unsupported'"
              @click="requestNotificationPermission"
            >
              {{ notificationPermissionLabel }}
            </BaseButton>
          </div>
          <p
            v-if="notificationError"
            role="alert"
            class="m-0 text-xs text-danger"
          >
            {{ notificationError }}
          </p>
          <p
            v-if="notificationPermission === 'denied'"
            class="m-0 rounded-lg bg-canvas px-3 py-2 text-xs leading-5 text-ink-muted"
          >
            浏览器当前已阻止此站点发送通知：请点击浏览器地址栏左侧的站点图标 →
            权限 → 将“通知”改为“允许”，然后点击右侧“重新检查权限”刷新状态。
          </p>
        </div>
      </div>
    </section>

    <section
      class="codex-preference-row"
      aria-labelledby="codex-appearance-title"
    >
      <div>
        <h2 id="codex-appearance-title" class="m-0 text-sm font-medium">
          外观
        </h2>
        <p class="mt-1 mb-0 text-xs text-ink-muted">选择适合你的阅读主题。</p>
      </div>
      <div
        class="codex-segmented flex gap-1 rounded-lg p-1"
        role="group"
        aria-label="主题"
      >
        <BaseButton
          v-for="theme in themeOptions"
          :key="theme.value"
          size="sm"
          :variant="preference === theme.value ? 'secondary' : 'ghost'"
          :aria-pressed="preference === theme.value"
          @click="setTheme(theme.value)"
          >{{ theme.label }}</BaseButton
        >
      </div>
    </section>

    <BaseModal
      :open="dialogMode === DialogMode.Rename"
      title="重命名电脑"
      size="sm"
      @close="closeDialog"
    >
      <form class="grid gap-4" @submit.prevent="renameSelectedHost">
        <BaseInput v-model="displayName" label="电脑名称" />
        <AppAlert
          v-if="renameError"
          variant="danger"
          title="重命名失败"
          :description="renameError"
        />
        <BaseButton
          type="submit"
          :loading="dialogSubmitting"
          :disabled="!displayName.trim()"
        >
          保存
        </BaseButton>
      </form>
    </BaseModal>

    <BaseModal
      :open="dialogMode === DialogMode.Revoke"
      title="撤销电脑"
      description="撤销后该电脑必须重新完成设备授权。"
      size="sm"
      @close="closeDialog"
    >
      <form class="grid gap-4" @submit.prevent="revokeSelectedHost">
        <AppAlert
          v-if="revokeError"
          variant="danger"
          title="撤销失败"
          :description="revokeError"
        />
        <BaseInput
          v-model="password"
          type="password"
          label="当前密码"
          autocomplete="current-password"
        />
        <BaseButton
          type="submit"
          variant="danger"
          :loading="dialogSubmitting"
          :disabled="!password"
        >
          <ShieldOff class="size-4" aria-hidden="true" />
          确认撤销
        </BaseButton>
      </form>
    </BaseModal>
  </section>
</template>

<script setup lang="ts">
import {
  KeyRound,
  Laptop,
  Plus,
  Pencil,
  Radio,
  RefreshCw,
  ShieldOff,
} from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import { openCodexEnrollment } from '~/composables/useCodexEnrollment'
import { RuntimeFeatureFlag, type ThemePreference } from '~/types/app'
import type { ApiErrorPayload } from '~/types/api'
import {
  CodexCapabilityCode,
  CodexHostCompatibilityState,
  CodexHostStatus,
  CodexHostUpdateState,
  type CodexHost,
} from '~/types/codex-host'
import { CodexRealtimeConnectionStatus } from '~/types/codex-realtime'
import {
  CODEX_APPROVALS_ROUTE,
  LOGIN_ROUTE,
  buildCodexTasksRoute,
} from '~/types/routes'
import { getCodexHostCompatibilityMessage } from '~/utils/codex-host-compatibility'
import { formatCodexHostStatusLabel } from '~/utils/codex-presentation'
import {
  readCodexBrowserNotificationPermission,
  refreshCodexBrowserNotificationPermission,
  requestCodexBrowserNotificationPermission,
  type CodexBrowserNotificationPermission,
} from '~/utils/codex-browser-notification'

enum DialogMode {
  Closed = 'closed',
  Rename = 'rename',
  Revoke = 'revoke',
}

definePageMeta({
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexHostManage],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: 'Codex 电脑设置',
})

const { preference, setTheme } = useTheme()
const themeOptions: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]

const authStore = useAuthStore()
const realtimeStore = useCodexRealtimeStore()
const devicesStore = useCodexDevicesStore()
const sessionStore = useCodexSessionStore()
const dialogMode = ref(DialogMode.Closed)
const selectedHost = ref<CodexHost | null>(null)
const displayName = ref('')
const password = ref('')
const revokeError = ref('')
const renameError = ref('')
const dialogSubmitting = ref(false)
const connectError = ref('')
const activatingHostId = ref<string | null>(null)
const notificationPermission = ref<CodexBrowserNotificationPermission>(
  readCodexBrowserNotificationPermission(),
)

const hasRegisteredHosts = computed(() => devicesStore.hosts.length > 0)
const activeHostCount = computed(
  () => devicesStore.hosts.filter((host) => host.connected).length,
)

// 将当前选中电脑排在首位，其次在线电脑
const orderedHosts = computed(() =>
  [...devicesStore.hosts].sort((left, right) => {
    if (left.host_id === sessionStore.selectedHostId) return -1
    if (right.host_id === sessionStore.selectedHostId) return 1
    if (left.connected !== right.connected) return left.connected ? -1 : 1
    return left.display_name.localeCompare(right.display_name)
  }),
)

const canUseComputer = (host: CodexHost): boolean =>
  host.status === CodexHostStatus.Online && !executionIssue(host)
const executionIssue = (host: CodexHost): string | null => {
  if (host.status === CodexHostStatus.Revoked) return null
  if (!host.connected)
    return host.status === CodexHostStatus.Online
      ? '电脑尚未连接，请检查本机连接助手。'
      : null
  const compatibilityMessage = getCodexHostCompatibilityMessage(
    host.compatibility,
  )
  if (compatibilityMessage) return compatibilityMessage
  if (host.connected && host.status === CodexHostStatus.Offline) {
    if (host.doctor.issue_codes.includes('cli_not_found')) {
      return '电脑已连接，但未检测到 Codex CLI，请在本机连接助手中检查路径。'
    }
    if (host.doctor.issue_codes.includes('app_server_start_failed')) {
      return '电脑已连接，但本机 Codex 未能启动，请查看连接助手诊断。'
    }
    return '电脑已连接，但本机执行环境尚未就绪，暂不能发起新任务。'
  }
  if (host.compatibility.state !== CodexHostCompatibilityState.Compatible)
    return '本机兼容状态待确认，请稍后刷新。'
  if (
    !host.capabilities.items.some(
      (item) => item.code === CodexCapabilityCode.TurnStart,
    )
  )
    return '本机尚未开放执行指令的能力，请查看连接助手诊断。'
  return null
}

const notificationPermissionLabel = computed(() => {
  const labels: Readonly<Record<CodexBrowserNotificationPermission, string>> = {
    default: '开启系统通知',
    granted: '已开启 · 重新检查',
    denied: '重新检查权限',
    unsupported: '当前浏览器不支持',
  }
  return labels[notificationPermission.value]
})

const realtimeStatusLabel = computed(() => {
  const labels: Record<CodexRealtimeConnectionStatus, string> = {
    [CodexRealtimeConnectionStatus.Idle]: '待连接',
    [CodexRealtimeConnectionStatus.Connecting]: '连接中',
    [CodexRealtimeConnectionStatus.Connected]: '已连接',
    [CodexRealtimeConnectionStatus.Reconnecting]: '重连中',
    [CodexRealtimeConnectionStatus.Resyncing]: '同步中',
    [CodexRealtimeConnectionStatus.AuthBlocked]: '需要重新登录',
    [CodexRealtimeConnectionStatus.Offline]: '已离线',
    [CodexRealtimeConnectionStatus.Incompatible]: '协议不兼容',
    [CodexRealtimeConnectionStatus.Error]: '连接错误',
  }
  return labels[realtimeStore.status]
})

const statusTone = (
  host: CodexHost,
): 'neutral' | 'success' | 'warning' | 'danger' => {
  const status = host.status
  if (canUseComputer(host)) return 'success'
  if (executionIssue(host)) return 'warning'
  if (status === CodexHostStatus.Incompatible) return 'warning'
  if (status === CodexHostStatus.Revoked) return 'danger'
  return 'neutral'
}

const compatibilityLabel = (state: CodexHostCompatibilityState): string =>
  ({
    [CodexHostCompatibilityState.Unknown]: '待检测',
    [CodexHostCompatibilityState.Compatible]: '兼容',
    [CodexHostCompatibilityState.ReadOnly]: '只读',
    [CodexHostCompatibilityState.UpgradeRequired]: '需要升级',
    [CodexHostCompatibilityState.Blocked]: '已阻断',
  })[state]

const compatibilityTone = (
  state: CodexHostCompatibilityState,
): 'neutral' | 'success' | 'warning' | 'danger' => {
  if (state === CodexHostCompatibilityState.Compatible) return 'success'
  if (state === CodexHostCompatibilityState.ReadOnly) return 'warning'
  if (state === CodexHostCompatibilityState.Unknown) return 'neutral'
  return 'danger'
}

const notificationChecking = ref(false)
const notificationError = ref('')
const requestNotificationPermission = async (): Promise<void> => {
  if (notificationChecking.value) return
  notificationChecking.value = true
  notificationError.value = ''
  try {
    const ask =
      notificationPermission.value === 'default' &&
      readCodexBrowserNotificationPermission() === 'default'
    notificationPermission.value = ask
      ? await requestCodexBrowserNotificationPermission()
      : await refreshCodexBrowserNotificationPermission()
  } catch {
    notificationError.value = '无法获取通知权限，请检查浏览器设置后重试。'
  } finally {
    notificationChecking.value = false
  }
}

const openRenameDialog = (host: CodexHost) => {
  selectedHost.value = host
  displayName.value = host.display_name
  renameError.value = ''
  dialogMode.value = DialogMode.Rename
}

const openRevokeDialog = (host: CodexHost) => {
  selectedHost.value = host
  password.value = ''
  renameError.value = ''
  revokeError.value = ''
  dialogMode.value = DialogMode.Revoke
}

const closeDialog = () => {
  if (dialogSubmitting.value) return
  dialogMode.value = DialogMode.Closed
  selectedHost.value = null
  password.value = ''
  renameError.value = ''
  revokeError.value = ''
}

const renameSelectedHost = async () => {
  if (!selectedHost.value || !displayName.value.trim()) return
  const selectedHostId = selectedHost.value.host_id
  dialogSubmitting.value = true
  renameError.value = ''
  try {
    await devicesStore.renameHost(selectedHost.value, displayName.value)
    dialogSubmitting.value = false
    closeDialog()
  } catch (error) {
    selectedHost.value =
      devicesStore.hosts.find((host) => host.host_id === selectedHostId) ??
      selectedHost.value
    const normalized = error as ApiErrorPayload
    renameError.value = normalized.message || '电脑重命名失败。'
  } finally {
    dialogSubmitting.value = false
  }
}

const revokeSelectedHost = async () => {
  if (!selectedHost.value || !password.value) return
  dialogSubmitting.value = true
  try {
    await devicesStore.revokeHost(selectedHost.value, password.value)
    dialogSubmitting.value = false
    closeDialog()
  } catch (error) {
    const normalized = error as ApiErrorPayload
    revokeError.value = normalized.message || '撤销电脑失败。'
  } finally {
    dialogSubmitting.value = false
  }
}

const activateComputer = async (host: CodexHost) => {
  if (activatingHostId.value) return
  activatingHostId.value = host.host_id
  connectError.value = ''
  try {
    await sessionStore.selectHost(host.host_id)
    await navigateTo(
      buildCodexTasksRoute({
        hostId: host.host_id,
        workspaceId: sessionStore.selectedWorkspaceId ?? undefined,
      }),
    )
  } catch (error) {
    connectError.value =
      (error as ApiErrorPayload).message || '启用电脑失败，请重试。'
  } finally {
    activatingHostId.value = null
  }
}

onMounted(() => {
  void devicesStore.loadHosts().catch(() => {
    connectError.value = devicesStore.errorLabel()
      ? ''
      : '电脑列表读取失败，请稍后重试。'
  })
})
</script>
