<template>
  <CodexMobileRemoteNavigator v-if="showMobileList" />
  <section
    v-else
    class="codex-tasks-landing flex h-full min-h-0 min-w-0 flex-col overflow-y-auto px-4 pt-14 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6"
  >
    <div
      class="codex-reading-column mx-auto flex w-full min-w-0 flex-1 flex-col gap-6"
      :class="isEmptyWorkspaceOrCompose ? 'justify-center py-6' : 'py-2'"
    >
      <div
        v-if="isMobile && isComposeMode"
        class="flex items-center justify-between gap-2"
      >
        <NuxtLink
          :to="mobileListRoute"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
        >
          <ArrowLeft class="size-4" aria-hidden="true" />
          返回会话列表
        </NuxtLink>
        <span class="truncate text-xs text-ink-muted">
          {{ sessionStore.selectedHost?.display_name || '新会话' }}
        </span>
      </div>

      <AppAlert
        v-if="pageError"
        variant="danger"
        title="会话加载失败"
        :description="pageError"
      />

      <!-- S01 & Visual: 新任务编辑区与目标项目/权限就近成组，点击新建立即可输入 -->
      <section class="grid min-w-0 gap-3" aria-label="新建会话">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h1
            class="m-0 text-xl font-semibold tracking-tight text-ink sm:text-2xl"
          >
            {{
              isEmptyWorkspaceOrCompose
                ? '今天想做什么？'
                : sessionStore.selectedWorkspace?.display_name || '选择项目'
            }}
          </h1>
          <span
            v-if="sessionStore.selectedWorkspace"
            class="text-xs text-ink-muted"
          >
            {{ rangeSummary }}
            <template
              v-if="runningCount > 0 && !sessionStore.showArchivedThreads"
            >
              ·
              <strong class="font-medium text-accent"
                >执行中 {{ runningCount }}</strong
              >
            </template>
          </span>
        </div>

        <AppAlert
          v-if="isCreationScope && sessionStore.threadCreateError"
          variant="danger"
          title="新建会话失败"
          :description="sessionStore.threadCreateError"
        >
          <BaseButton
            size="sm"
            variant="secondary"
            :loading="sessionStore.creatingThread"
            :disabled="Boolean(sessionStore.createThreadBlockReason)"
            @click="retryCreateConversation"
          >
            保留文本并重试创建
          </BaseButton>
        </AppAlert>

        <div v-if="workspaceDraftKey" class="grid min-w-0 gap-1.5">
          <CodexExecutionSummaryBar
            :host="sessionStore.selectedHost"
            :workspace="sessionStore.selectedWorkspace"
            :can-operate="canOperate"
            :return-to="route.fullPath"
          />
          <div
            v-if="landingSubmission?.key === workspaceDraftKey"
            class="grid justify-items-end gap-1 text-xs text-ink-muted"
            role="status"
          >
            <span>正在创建会话，准备发送…</span>
            <p
              class="m-0 max-h-24 max-w-full overflow-auto rounded-xl bg-surface-muted px-3 py-2 whitespace-pre-wrap break-words text-sm text-ink"
            >
              {{ landingSubmission.message }}
            </p>
          </div>
          <CodexComposer
            ref="composeEditor"
            :key="workspaceDraftKey"
            v-model="composeDraft"
            :submitting="sendingFromLanding"
            :disabled="!canComposeInput"
            :submit-disabled="composeSubmitDisabled"
            :submit-disabled-reason="composeSubmitDisabledReason"
            :disabled-reason="composeInputDisabledReason"
            :auto-focus-desktop="isComposeMode && isCreationScope"
            @submit="submitFromLanding"
          />
          <p
            v-if="isCreatingCurrentWorkspace"
            class="m-0 flex items-center gap-1.5 px-1 text-xs text-ink-muted"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle class="size-3.5 animate-spin" aria-hidden="true" />
            正在准备新会话，可以继续输入。
          </p>
          <p
            v-else-if="composeSubmitDisabledReason"
            class="m-0 px-1 text-xs text-ink-muted"
            role="status"
          >
            {{ composeSubmitDisabledReason }}
          </p>
        </div>
        <p
          v-else-if="!sessionStore.loading && !loadingRoute"
          class="m-0 text-sm text-ink-muted"
        >
          请先在左侧选择项目，或前往电脑设置连接可用电脑。
        </p>
      </section>

      <!-- F03 & F06: 最近会话列表、状态快捷过滤与无匹配搜索一致反馈 -->
      <section
        v-if="!isComposeMode && sessionStore.selectedWorkspace"
        class="grid min-w-0 gap-3"
        aria-label="最近会话"
      >
        <header class="flex flex-wrap items-center justify-between gap-2">
          <div
            class="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="按状态筛选最近会话"
          >
            <button
              v-for="chip in statusFilterChips"
              :key="chip.key"
              type="button"
              class="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors"
              :class="
                activeStatusFilter === chip.key
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink'
              "
              :aria-pressed="activeStatusFilter === chip.key"
              @click="activeStatusFilter = chip.key"
            >
              <span>{{ chip.label }}</span>
              <span class="tabular-nums opacity-80">{{ chip.count }}</span>
            </button>
          </div>
        </header>

        <AppSkeleton
          v-if="sessionStore.loading || sessionStore.threadsLoading"
          class="h-40"
        />

        <!-- F06: 主区与侧栏搜索空态完全一致，并提供一键清除搜索 -->
        <div
          v-else-if="filteredRecentEntries.length === 0"
          class="grid justify-items-center gap-2.5 rounded-xl border border-line bg-canvas/50 px-6 py-8 text-center"
        >
          <p class="m-0 text-sm text-ink-muted">
            {{ recentEmptyMessage }}
          </p>
          <div class="flex flex-wrap justify-center gap-2">
            <BaseButton
              v-if="sessionStore.threadSearchTerm"
              size="sm"
              variant="secondary"
              @click="clearSearch"
            >
              清除搜索
            </BaseButton>
            <BaseButton
              v-if="activeStatusFilter !== 'all'"
              size="sm"
              variant="ghost"
              @click="activeStatusFilter = 'all'"
            >
              查看全部状态
            </BaseButton>
          </div>
        </div>

        <div
          v-else
          class="grid divide-y divide-line rounded-xl border border-line bg-surface"
        >
          <NuxtLink
            v-for="entry in filteredRecentEntries"
            :key="entry.thread.upstream_thread_id"
            :to="threadRoute(entry.thread)"
            class="flex min-h-13 min-w-0 items-center justify-between gap-3 px-4 py-2.5 no-underline transition-colors hover:bg-surface-muted/70"
            :title="entry.title.full"
            :aria-label="`${entry.title.full}，${entry.status.label}`"
            @click="sessionStore.selectThread(entry.thread.upstream_thread_id)"
          >
            <div class="grid min-w-0 flex-1 gap-0.5">
              <span class="flex min-w-0 items-center gap-1.5">
                <Pin
                  v-if="entry.thread.is_pinned"
                  class="size-3 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                <span
                  class="truncate text-[0.875rem] leading-5 font-medium text-ink"
                >
                  {{ entry.title.summary }}
                </span>
              </span>
              <span
                class="flex items-center gap-1.5 text-xs leading-[1.125rem] text-ink-muted"
              >
                <span :class="codexStatusToneClass(entry.status.tone)">
                  {{ entry.status.label }}
                </span>
                <span aria-hidden="true">·</span>
                <span>{{
                  formatCodexRelativeTime(entry.thread.recency_at)
                }}</span>
              </span>
            </div>
            <ChevronRight
              class="size-4 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
          </NuxtLink>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronRight, LoaderCircle, Pin } from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import { getCodexTurnSubmissionBlockReason } from '~/stores/codex-session'
import { codexConversationDraftKey } from '~/utils/codex-draft-session'
import { normalizeApiError } from '~/utils/errors'
import type { CodexThread } from '~/types/codex-thread'
import {
  LOGIN_ROUTE,
  buildCodexTaskRoute,
  buildCodexTasksRoute,
} from '~/types/routes'
import {
  formatCodexThreadRangeSummary,
  formatCodexThreadTitle,
  formatCodexRelativeTime,
  codexStatusToneClass,
  resolveCodexThreadStatus,
} from '~/utils/codex-presentation'

definePageMeta({
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexRead],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: 'Codex 会话',
})

type StatusFilterKey = 'all' | 'awaiting_approval' | 'failed' | 'running'

const sessionStore = useCodexSessionStore()
const realtimeStore = useCodexRealtimeStore()
const router = useRouter()
const approvalsStore = useCodexApprovalsStore()
const uiStore = useCodexUiStore()
const authStore = useAuthStore()
const route = useRoute()
const { isMobile } = useBreakpoints()

const pageError = ref('')
const loadingRoute = ref(true)
const transferring = ref(false)
let disposed = false
const sendingFromLanding = ref(false)
const landingSubmission = ref<{ key: string; message: string } | null>(null)
const activeStatusFilter = ref<StatusFilterKey>('all')
const composeEditor = ref<{
  focusInput: () => void
  getSelectionSnapshot: () => { start: number; end: number; focused: boolean }
} | null>(null)

const isComposeMode = computed(() => route.query.compose === '1')

const showMobileList = computed(() => isMobile.value && !isComposeMode.value)
const routeHost = computed(() =>
  typeof route.query.hostId === 'string' ? route.query.hostId : undefined,
)
const routeWorkspace = computed(() =>
  typeof route.query.workspaceId === 'string'
    ? route.query.workspaceId
    : undefined,
)
const workspaceDraftKey = computed(() => {
  if (
    (routeHost.value && routeHost.value !== sessionStore.selectedHostId) ||
    (routeWorkspace.value &&
      routeWorkspace.value !== sessionStore.selectedWorkspaceId) ||
    !sessionStore.selectedWorkspace?.enabled
  )
    return ''
  const hostId = sessionStore.selectedHostId ?? ''
  const workspaceId = sessionStore.selectedWorkspaceId ?? ''
  const owner = authStore.principal?.subject_id
  return owner &&
    owner === sessionStore.selectedWorkspace.owner_subject_id &&
    hostId &&
    workspaceId
    ? JSON.stringify([owner, hostId, workspaceId])
    : ''
})

// S01: 按主机+项目隔离新建草稿，切项目绝不串稿
const composeDraft = computed({
  get: () =>
    workspaceDraftKey.value
      ? (uiStore.composeDraftsByWorkspaceKey[workspaceDraftKey.value] ?? '')
      : '',
  set: (value: string) => {
    if (!workspaceDraftKey.value) return
    uiStore.setComposeDraft(workspaceDraftKey.value, value)
  },
})

const canOperate = computed(() => authStore.canScope(AuthScope.CodexOperate))
const isCreationScope = computed(
  () =>
    Boolean(workspaceDraftKey.value) &&
    sessionStore.creatingThreadScope?.hostId === sessionStore.selectedHostId &&
    sessionStore.creatingThreadScope?.workspaceId ===
      sessionStore.selectedWorkspaceId,
)
const isCreatingCurrentWorkspace = computed(
  () => sessionStore.creatingThread && isCreationScope.value,
)

// S01: 创建期间始终允许打字，仅在尚未就绪时禁用提交并说明原因
const canComposeInput = computed(
  () =>
    Boolean(workspaceDraftKey.value) &&
    authStore.canScope(AuthScope.CodexOperate) &&
    authStore.canScope(AuthScope.CodexFiles) &&
    authStore.canScope(AuthScope.CodexTerminal),
)

const composeInputDisabledReason = computed(() => {
  if (!sessionStore.selectedWorkspaceId) return '请先选择项目。'
  return '当前账号没有发送指令所需权限。'
})

const composeSubmitDisabledReason = computed(() => {
  if (!canComposeInput.value) return composeInputDisabledReason.value
  if (sessionStore.creatingThread || transferring.value)
    return '正在准备新会话，就绪后即可发送。'
  return (
    sessionStore.createThreadBlockReason ||
    getCodexTurnSubmissionBlockReason(
      realtimeStore.status,
      sessionStore.selectedHost,
    ) ||
    ''
  )
})
const composeSubmitDisabled = computed(
  () => Boolean(composeSubmitDisabledReason.value) || sendingFromLanding.value,
)

const mobileListRoute = computed(() =>
  buildCodexTasksRoute({
    hostId: sessionStore.selectedHostId ?? undefined,
    workspaceId: sessionStore.selectedWorkspaceId ?? undefined,
    searchTerm: sessionStore.threadSearchTerm || undefined,
    archived: sessionStore.showArchivedThreads,
  }),
)

const decoratedThreads = computed(() =>
  sessionStore.threads.map((thread) => ({
    thread,
    title: formatCodexThreadTitle(thread),
    status: resolveCodexThreadStatus(
      thread,
      approvalsStore.pendingForThread(thread.upstream_thread_id).length,
    ),
  })),
)

const awaitingApprovalCount = computed(
  () =>
    decoratedThreads.value.filter(
      (entry) => entry.status.key === 'awaiting_approval',
    ).length,
)

const failedCount = computed(
  () =>
    decoratedThreads.value.filter((entry) => entry.status.key === 'failed')
      .length,
)

const runningCount = computed(
  () => decoratedThreads.value.filter((entry) => entry.status.isRunning).length,
)

const statusFilterChips = computed(() => {
  const chips: { key: StatusFilterKey; label: string; count: number }[] = [
    { key: 'all', label: '最近会话', count: decoratedThreads.value.length },
  ]
  if (awaitingApprovalCount.value > 0) {
    chips.push({
      key: 'awaiting_approval',
      label: '等待审批',
      count: awaitingApprovalCount.value,
    })
  }
  if (failedCount.value > 0) {
    chips.push({ key: 'failed', label: '失败', count: failedCount.value })
  }
  if (runningCount.value > 0) {
    chips.push({ key: 'running', label: '执行中', count: runningCount.value })
  }
  return chips
})

watch(statusFilterChips, (chips) => {
  if (!chips.some((chip) => chip.key === activeStatusFilter.value))
    activeStatusFilter.value = 'all'
})
watch(
  [
    workspaceDraftKey,
    () => sessionStore.threadSearchTerm,
    () => sessionStore.showArchivedThreads,
  ],
  () => {
    activeStatusFilter.value = 'all'
  },
)
const filteredRecentEntries = computed(() => {
  if (activeStatusFilter.value === 'all') {
    return decoratedThreads.value.slice(0, 12)
  }
  return decoratedThreads.value.filter(
    (entry) => entry.status.key === activeStatusFilter.value,
  )
})

const isEmptyWorkspaceOrCompose = computed(
  () =>
    isComposeMode.value ||
    (!sessionStore.threadSearchTerm &&
      !sessionStore.showArchivedThreads &&
      sessionStore.threads.length === 0),
)

const rangeSummary = computed(() =>
  formatCodexThreadRangeSummary({
    archived: sessionStore.showArchivedThreads,
    searchTerm: sessionStore.threadSearchTerm,
    count: sessionStore.threads.length,
    hasMore: Boolean(sessionStore.threadNextCursor),
  }),
)

const recentEmptyMessage = computed(() => {
  const scope = sessionStore.showArchivedThreads ? '已归档' : '未归档'
  if (sessionStore.threadSearchTerm) {
    return `在${scope}中匹配「${sessionStore.threadSearchTerm}」0 条。`
  }
  if (activeStatusFilter.value !== 'all') {
    return '当前状态下没有会话。'
  }
  return sessionStore.showArchivedThreads
    ? '当前项目暂无已归档会话。'
    : '当前项目还没有会话，可以直接在上方输入开始新任务。'
})

const threadRoute = (thread: CodexThread): string =>
  buildCodexTaskRoute(thread.upstream_thread_id, {
    hostId: thread.host_id,
    workspaceId: thread.workspace_id,
    searchTerm: sessionStore.threadSearchTerm || undefined,
    archived: sessionStore.showArchivedThreads,
  })

// Sidebar, mobile and landing share one handoff. No write can be triggered
// by a route or a watch alone. Only the explicit landing submit supplies text.
const transferDraftAndNavigate = async (
  created: CodexThread,
  message?: string,
): Promise<void> => {
  const key = JSON.stringify([
    created.owner_subject_id,
    created.host_id,
    created.workspace_id,
  ])
  const id = created.upstream_thread_id
  const draftKey = codexConversationDraftKey(
    created.owner_subject_id,
    created.host_id,
    created.workspace_id,
    id,
  )
  if (
    created.owner_subject_id !== authStore.principal?.subject_id ||
    disposed ||
    transferring.value ||
    key !== workspaceDraftKey.value ||
    sessionStore.createdThreadId !== id ||
    router.currentRoute.value.fullPath !== route.fullPath
  )
    return
  transferring.value = true
  sessionStore.createdThreadId = null
  const selection = composeEditor.value?.getSelectionSnapshot()
  const nextDraft = composeDraft.value
  sessionStore.selectThread(id)
  if (nextDraft) uiStore.setDraft(draftKey, nextDraft)
  if (selection) uiStore.setPendingComposerSelection(draftKey, selection)
  try {
    const target = threadRoute(created)
    await navigateTo(target, { replace: true })
    const current = router.currentRoute.value
    if (
      current.params.threadId !== id ||
      sessionStore.selectedThreadId !== id ||
      sessionStore.selectedWorkspaceId !== created.workspace_id ||
      sessionStore.selectedHostId !== created.host_id
    )
      return
    const latest = uiStore.composeDraftsByWorkspaceKey[key] ?? ''
    if (
      latest !== nextDraft &&
      (uiStore.draftsByThreadId[draftKey] ?? '') === nextDraft
    )
      uiStore.setDraft(draftKey, latest)
    uiStore.clearComposeDraft(key)
    landingSubmission.value = null
    if (!message) return
    if (sessionStore.turnWriteBlockReason) {
      const remaining = uiStore.draftsByThreadId[draftKey]
      uiStore.setDraft(
        draftKey,
        remaining ? `${message}\n\n${remaining}` : message,
      )
      return
    }
    // Failures are attached to this operation's timeline item. Never replace
    // the next draft or dispatch against a different route.
    await sessionStore.sendMessage(message).catch((error) => {
      if (
        sessionStore.selectedThreadId !== id ||
        sessionStore.selectedSubmissionPhase ||
        sessionStore.selectedHostId !== created.host_id ||
        authStore.principal?.subject_id !== created.owner_subject_id
      )
        return
      sessionStore.lastError = normalizeApiError(error)
      const next = uiStore.draftsByThreadId[draftKey]
      uiStore.setDraft(draftKey, next ? `${message}\n\n${next}` : message)
    })
  } catch (error) {
    if (!disposed) pageError.value = normalizeApiError(error).message
  } finally {
    transferring.value = false
  }
}

const consumeCreatedThread = () => {
  const id = sessionStore.createdThreadId
  if (
    !id ||
    !isComposeMode.value ||
    !isCreationScope.value ||
    sendingFromLanding.value
  )
    return
  const thread = sessionStore.projection.threadsById[id]
  if (thread && composeEditor.value) void transferDraftAndNavigate(thread)
}

const startConversation = async (message?: string): Promise<void> => {
  if (
    !workspaceDraftKey.value ||
    sessionStore.creatingThread ||
    transferring.value ||
    sendingFromLanding.value
  )
    return
  const requestedRoute = route.fullPath
  const owner = authStore.principal?.subject_id
  const key = workspaceDraftKey.value
  if (message) {
    landingSubmission.value = { key, message }
    composeDraft.value = ''
  }
  sendingFromLanding.value = true
  try {
    const created = await sessionStore.startUnifiedThreadCreation()
    if (created && route.fullPath === requestedRoute && !showMobileList.value)
      await transferDraftAndNavigate(created, message)
  } catch (error) {
    if (!sessionStore.threadCreateError && !disposed)
      pageError.value = normalizeApiError(error).message
  } finally {
    if (
      message &&
      landingSubmission.value &&
      owner === authStore.principal?.subject_id
    ) {
      const next = uiStore.composeDraftsByWorkspaceKey[key]
      uiStore.setComposeDraft(key, next ? `${message}\n\n${next}` : message)
    }
    landingSubmission.value = null
    sendingFromLanding.value = false
  }
}

const retryCreateConversation = () => startConversation()
const submitFromLanding = (message: string) => {
  if (!composeSubmitDisabled.value && message.trim())
    void startConversation(message.trim())
}

const clearSearch = async (): Promise<void> => {
  await navigateTo(
    buildCodexTasksRoute({
      hostId: sessionStore.selectedHostId ?? undefined,
      workspaceId: sessionStore.selectedWorkspaceId ?? undefined,
      archived: sessionStore.showArchivedThreads,
    }),
  )
}

/** 路由查询是筛选事实源，统一交给 session action 处理请求隔离和恢复失效。 */
const applyRouteFilters = async (reload: boolean): Promise<void> => {
  const searchTerm =
    typeof route.query.search === 'string' ? route.query.search.trim() : ''
  const showArchived = route.query.archived === 'true'
  await sessionStore.applyRouteFilters({ searchTerm, showArchived, reload })
}

let routeLoad = 0
const restoreLanding = async () => {
  const generation = ++routeLoad
  if (showMobileList.value) return
  pageError.value = ''
  loadingRoute.value = true
  try {
    await applyRouteFilters(false)
    if (generation !== routeLoad || disposed) return
    if (isComposeMode.value && isCreationScope.value) {
      consumeCreatedThread()
      return
    }
    const restored = await sessionStore.restoreRouteSelection({
      hostId: routeHost.value,
      workspaceId: routeWorkspace.value,
    })
    if (generation !== routeLoad || disposed) return
    if (!restored && (routeWorkspace.value || !sessionStore.selectedHostId))
      throw new Error(sessionStore.selectionError || '无法恢复项目。')
    consumeCreatedThread()
  } catch (error) {
    if (generation === routeLoad && !disposed)
      pageError.value = normalizeApiError(error).message
  } finally {
    if (generation === routeLoad) loadingRoute.value = false
  }
}

watch(
  [showMobileList, routeHost, routeWorkspace, isComposeMode],
  () => void restoreLanding(),
)
watch([() => route.query.search, () => route.query.archived], () => {
  if (!showMobileList.value)
    void applyRouteFilters(true).catch((error) => {
      pageError.value = normalizeApiError(error).message
    })
})
watch(
  [
    () => sessionStore.createdThreadId,
    isComposeMode,
    workspaceDraftKey,
    composeEditor,
  ],
  consumeCreatedThread,
  { flush: 'post' },
)
onMounted(() => void restoreLanding())
onBeforeUnmount(() => {
  disposed = true
})
</script>
