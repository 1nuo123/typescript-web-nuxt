<template>
  <section
    class="codex-conversation grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-surface"
  >
    <div class="min-w-0">
      <CodexConversationHeader
        :active-turn="activeTurn"
        :compacting="compacting"
        :can-compact="canCompact"
        :can-operate="canOperate"
        :restoring="restoring"
        :route-host-id="routeHostId"
        :route-workspace-id="routeWorkspaceId"
        @compact="compact"
        @open-context="openConversationContext"
        @archive-error="pageError = $event"
      />
    </div>

    <div class="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <div
        v-if="
          pageError ||
          turnFailureMessage ||
          approvalDeliveryStatus ||
          stalled ||
          historyWarning ||
          pendingApprovals.length
        "
        class="max-h-[50%] shrink-0 overflow-y-auto overscroll-contain"
      >
        <!-- C01 & C04 & C05: 保留会话外壳与返回能力，不重复叠放已归档提示卡 -->
        <div
          v-if="
            pageError ||
            turnFailureMessage ||
            approvalDeliveryStatus ||
            stalled ||
            historyWarning
          "
          data-codex-conversation-alerts
          class="codex-reading-column grid w-full shrink-0 gap-2 px-3 pt-2 sm:px-4"
        >
          <AppAlert
            v-if="pageError"
            variant="danger"
            title="操作失败"
            :description="pageError"
          >
            <BaseButton
              size="sm"
              variant="secondary"
              :loading="resyncing"
              @click="identityVerified ? resync() : hydrateConversation()"
            >
              核对状态
            </BaseButton>
          </AppAlert>
          <AppAlert
            v-else-if="turnFailureMessage"
            variant="danger"
            title="本轮执行失败"
            :description="turnFailureMessage"
          >
            <BaseButton
              size="sm"
              variant="secondary"
              :loading="resyncing"
              @click="resync"
            >
              核对最新状态
            </BaseButton>
          </AppAlert>
          <AppAlert
            v-else-if="approvalDeliveryStatus"
            :variant="approvalDeliveryStatus.variant"
            :title="approvalDeliveryStatus.title"
            :description="approvalDeliveryStatus.description"
          >
            <BaseButton
              size="sm"
              variant="secondary"
              @click="captureApprovalReturnAnchor"
            >
              前往审批中心
            </BaseButton>
          </AppAlert>
          <AppAlert
            v-else-if="stalled"
            variant="warning"
            title="会话状态等待同步"
            :description="stalledDescription"
          >
            <BaseButton
              size="sm"
              variant="secondary"
              :disabled="resyncing"
              @click="resync"
            >
              <RefreshCw class="size-3.5" aria-hidden="true" />{{
                resyncing ? '核对中…' : '核对状态'
              }}
            </BaseButton>
          </AppAlert>
          <AppAlert
            v-else-if="historyWarning"
            variant="info"
            :title="historyWarning.title"
            :description="historyWarning.description"
          >
            <BaseButton
              v-if="historyWarning.canReload"
              size="sm"
              variant="secondary"
              :loading="reloadingHistory"
              @click="reloadFullHistory"
            >
              重新加载历史
            </BaseButton>
            <BaseButton
              v-if="historyWarning.canResync"
              size="sm"
              variant="ghost"
              :loading="resyncing"
              @click="resync"
            >
              核对最新状态
            </BaseButton>
          </AppAlert>
        </div>

        <div
          v-if="pendingApprovals.length"
          data-codex-approval-prompt-slot
          class="shrink-0 px-3 pt-2 sm:px-4"
        >
          <CodexApprovalPrompt
            :approvals="pendingApprovals"
            :count="pendingApprovals.length"
            @open="captureApprovalReturnAnchor"
          />
        </div>
      </div>

      <!-- C01: 恢复期间在时间线区域显示占位，绝不清空整个页面壳与编辑器 -->
      <div
        v-if="
          !identityVerified ||
          (restoring && sessionStore.selectedTimeline.length === 0)
        "
        class="codex-reading-column grid min-h-0 flex-1 content-center justify-items-center gap-3 px-4 py-6 text-sm text-ink-muted"
        aria-live="polite"
      >
        <LoaderCircle
          v-if="restoring"
          class="size-5 animate-spin text-accent"
          aria-hidden="true"
        />
        <span v-if="restoring">{{
          identityVerified ? '正在加载会话历史…' : '正在核对会话身份与执行权限…'
        }}</span>
      </div>

      <div
        v-else
        class="flex min-h-0 min-w-0 flex-1 flex-col px-2 py-2 sm:px-4"
      >
        <div
          v-if="sessionStore.selectedHistoryCursor"
          class="mb-2 flex shrink-0 justify-center"
        >
          <BaseButton size="sm" variant="secondary" @click="loadMoreHistory">
            加载更早记录
          </BaseButton>
        </div>
        <div class="min-h-0 flex-1">
          <CodexTimeline
            :key="threadId"
            ref="timeline"
            :confirmation-required-operation-ids="
              sessionStore.confirmationRequiredOperationIds
            "
            :optimistic-phase-by-operation-id="
              sessionStore.optimisticPhaseByOperationId
            "
            :turns-by-id="sessionStore.projection.turnsById"
            :items="sessionStore.selectedTimeline"
            :thread-id="threadId"
            :working="showPrimaryProgress"
            :working-label="primaryProgressLabel"
            :hide-inline-working-indicator="true"
            :suppress-empty-prompt="
              Boolean(historyWarning) ||
              isCenteredEmptyLayout ||
              Boolean(pageError) ||
              realtimeStore.historyStatus === 'failed' ||
              archived
            "
            :history-incomplete="historyIncomplete"
            @open-context="openTimelineContext"
            @retry="retryMessage"
            @reclaim="reclaimFailedMessage"
            @verify-status="verifySubmittedStatus"
            @reload="reloadTimelineBody"
            @follow-state-change="handleTimelineFollowChange"
          />
        </div>
      </div>
    </div>

    <!-- 统一阅读列底部区域：独立回底条 + 单一进度与中断条 + 执行目标栏 + 输入框或已归档只读栏 -->
    <footer
      class="codex-composer-dock min-w-0 px-3 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4"
      :class="
        isCenteredEmptyLayout ? 'codex-composer-dock--empty-centered' : ''
      "
    >
      <div class="codex-reading-column mx-auto grid w-full min-w-0 gap-1.5">
        <!-- Visual: 空会话时“今天想做什么？”与输入框成组展示，首条发出后原位过渡到贴底 -->
        <div
          v-if="isCenteredEmptyLayout"
          class="mb-3 grid justify-items-center gap-1 text-center"
        >
          <p
            class="m-0 text-xl font-semibold tracking-tight text-ink sm:text-2xl"
          >
            今天想做什么？
          </p>
          <p class="m-0 text-xs text-ink-muted">
            下方已显示当前项目与访问权限，发送后将保持在当前会话中跟进。
          </p>
        </div>

        <!-- R05: 独立短操作区位于输入框上方，绝不遮挡正文文本 -->
        <div v-if="showScrollToLatestBar" class="flex justify-center">
          <button
            type="button"
            class="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-elevated px-3.5 py-1 text-xs font-medium text-ink shadow-card hover:bg-surface-muted"
            data-codex-jump-latest
            @click="timeline?.resumeFollowing()"
          >
            <ArrowDown class="size-3.5 text-accent" aria-hidden="true" />
            <span>{{
              timelineFollowState.hasNewContent
                ? '有新回复 · 回到最新'
                : '回到最新'
            }}</span>
          </button>
        </div>

        <!-- S05 & S06: 单一主要进度提示行 + 位置稳定的中断按钮（不随草稿有无左右移动） -->
        <div
          v-if="showPrimaryProgress"
          class="flex min-h-10 items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-1.5 text-xs"
          role="status"
          aria-live="polite"
        >
          <span class="flex min-w-0 items-center gap-2 font-medium text-ink">
            <LoaderCircle
              class="size-3.5 shrink-0 animate-spin text-accent"
              aria-hidden="true"
            />
            <span class="truncate">{{ primaryProgressLabel }}</span>
          </span>
          <CodexTurnActions
            v-if="activeTurn && canOperate"
            :interrupting="interrupting || interruptRequested"
            :disabled-reason="interruptBlockReason"
            @interrupt="interrupt"
          />
        </div>

        <!-- C04: 已归档会话以包含“恢复会话”的只读底栏替换禁用输入区 -->
        <div
          v-if="archived"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas px-4 py-3 text-sm"
          role="region"
          aria-label="已归档只读状态"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <Archive
              class="size-4 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
            <span class="min-w-0 text-xs leading-5 text-ink-muted sm:text-sm">
              {{ archiveBlockReason || '此会话已归档，恢复后可继续发送指令。' }}
            </span>
          </div>
          <BaseButton
            v-if="!archiveBlockReason"
            size="sm"
            :loading="restoringArchive"
            @click="restoreArchivedThread"
          >
            <ArchiveRestore class="size-4" aria-hidden="true" />
            {{ restoringArchive ? '恢复中…' : '恢复会话' }}
          </BaseButton>
        </div>

        <template v-else>
          <!-- S04: 输入区上方单行显示“项目 · 当前权限”，点击查看详情 -->
          <CodexExecutionSummaryBar
            :host="resolvedHost"
            :workspace="resolvedWorkspace"
            :thread="thread"
            :can-operate="canOperate"
            :return-to="route.fullPath"
          />

          <div
            v-if="visibleSubmitReason"
            class="flex items-center justify-between gap-2 px-2 text-xs text-ink-muted"
            role="status"
          >
            <span>{{ visibleSubmitReason }}</span>
            <BaseButton
              v-if="needsConfirmation"
              size="sm"
              variant="ghost"
              :loading="resyncing"
              @click="resync"
              >核对状态</BaseButton
            >
          </div>
          <CodexComposer
            ref="composer"
            :key="draftKey || threadId"
            v-model="draft"
            :active-turn="activeTurn"
            :submitting="submitting"
            :disabled="composerDisabled"
            :submit-disabled="Boolean(submitReason)"
            :submit-disabled-reason="submitReason || undefined"
            :disabled-reason="composerDisabledReason"
            @before-height-change="captureTimelineAnchor"
            @height-change="restoreTimelineAnchor"
            @submit="send"
          />
        </template>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  LoaderCircle,
  RefreshCw,
} from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import { CodexCapabilityCode, CodexHostStatus } from '~/types/codex-host'
import {
  CodexTimelineItemKind,
  CodexTimelineItemStatus,
} from '~/types/codex-item'
import {
  CodexThreadHistoryStatus,
  CodexThreadStatus,
} from '~/types/codex-thread'
import { CodexApprovalState } from '~/types/codex-approval'
import { CodexTurnPhase } from '~/types/codex-turn'
import type { CodexTimelineScrollAnchor } from '~/types/codex-timeline-scroll'
import { buildCodexApprovalsRoute, LOGIN_ROUTE } from '~/types/routes'
import { normalizeApiError } from '~/utils/errors'
import { getCodexRealtimeWriteBlockReason } from '~/utils/codex-realtime-write-guard'
import {
  CodexContextView,
  type CodexComposerSelectionSnapshot,
} from '~/stores/codex-ui'
import {
  codexConversationDraftKey,
  getCodexDraftStorage,
  readCodexDraftSession,
  writeCodexDraftSession,
  type CodexDraftSessionScope,
} from '~/utils/codex-draft-session'
import { isCodexTurnRuntimeStalled } from '~/utils/codex-turn-runtime'

definePageMeta({
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexRead],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: 'Codex 会话详情',
})

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const sessionStore = useCodexSessionStore()
const realtimeStore = useCodexRealtimeStore()
const approvalStore = useCodexApprovalsStore()
const uiStore = useCodexUiStore()

const threadId = computed(() => String(route.params.threadId || ''))
const thread = computed(() =>
  identityVerified.value ? sessionStore.selectedThread : null,
)
const routeHostId = computed(() =>
  typeof route.query.hostId === 'string' ? route.query.hostId : undefined,
)
const routeWorkspaceId = computed(() =>
  typeof route.query.workspaceId === 'string'
    ? route.query.workspaceId
    : undefined,
)
const resolvedHost = computed(() =>
  routeHostId.value
    ? (sessionStore.projection.hostsById[routeHostId.value] ?? null)
    : identityVerified.value
      ? sessionStore.selectedHost
      : null,
)
const resolvedWorkspace = computed(() => {
  const workspace = routeWorkspaceId.value
    ? sessionStore.projection.workspacesById[routeWorkspaceId.value]
    : identityVerified.value
      ? sessionStore.selectedWorkspace
      : null
  return workspace?.host_id === resolvedHost.value?.host_id
    ? (workspace ?? null)
    : null
})

const routeContextView = computed<CodexContextView | null>(() => {
  const context = route.query.context
  return Object.values(CodexContextView).includes(context as CodexContextView)
    ? (context as CodexContextView)
    : null
})
const routeContextItemId = computed(() =>
  typeof route.query.contextItem === 'string' ? route.query.contextItem : null,
)
const routeTimelineAnchor = computed<CodexTimelineScrollAnchor | null>(() => {
  const itemId = route.query.timelineAnchorItem
  const offsetText = route.query.timelineAnchorOffset
  if (typeof itemId !== 'string' || typeof offsetText !== 'string') return null
  const offset = Number(offsetText)
  return Number.isFinite(offset) && Math.abs(offset) <= 1_000_000
    ? { itemId, offset }
    : null
})
/** Context 覆盖层关闭后的阅读锚点只写入当前 URL 历史状态，不包含正文或草稿。 */
const routeContextReturnAnchor = computed<CodexTimelineScrollAnchor | null>(
  () => {
    const itemId = route.query.contextAnchorItem
    const offsetText = route.query.contextAnchorOffset
    if (typeof itemId !== 'string' || typeof offsetText !== 'string')
      return null
    const offset = Number(offsetText)
    return Number.isFinite(offset) && Math.abs(offset) <= 1_000_000
      ? { itemId, offset }
      : null
  },
)

const activeTurn = computed(() => Boolean(thread.value?.active_turn_id))
const archived = computed(() => Boolean(thread.value?.archived))
const pendingApprovals = computed(() =>
  identityVerified.value ? approvalStore.pendingForThread(threadId.value) : [],
)
const approvalReturnAnchor = ref<CodexTimelineScrollAnchor | null>(null)
const approvalCenterRoute = computed(() => {
  const query = { ...route.query }
  if (approvalReturnAnchor.value) {
    query.timelineAnchorItem = approvalReturnAnchor.value.itemId
    query.timelineAnchorOffset = String(approvalReturnAnchor.value.offset)
  }
  return buildCodexApprovalsRoute({
    threadId: threadId.value,
    returnTo: router.resolve({ path: route.path, query, hash: route.hash })
      .fullPath,
  })
})

const canOperate = computed(() => authStore.canScope(AuthScope.CodexOperate))
const canUseTools = computed(
  () =>
    canOperate.value &&
    authStore.canScope(AuthScope.CodexFiles) &&
    authStore.canScope(AuthScope.CodexTerminal),
)
const canCompact = computed(
  () =>
    canOperate.value &&
    Boolean(
      sessionStore.selectedHost?.capabilities.items.some(
        (item) => item.code === CodexCapabilityCode.ThreadCompact,
      ),
    ),
)
const archiveBlockReason = computed(() =>
  thread.value ? sessionStore.archiveBlockReasonFor(thread.value) : null,
)
const interruptBlockReason = computed(() =>
  getCodexRealtimeWriteBlockReason(
    realtimeStore.status,
    'interrupt',
    sessionStore.selectedHost,
  ),
)

const submitting = computed(
  () =>
    identityVerified.value &&
    sessionStore.selectedSubmissionPhase === 'sending',
)
const needsConfirmation = computed(
  () =>
    identityVerified.value &&
    ['accepted', 'unconfirmed'].includes(
      sessionStore.selectedSubmissionPhase ?? '',
    ),
)
const resyncing = ref(false)
const reloadingHistory = computed(
  () => realtimeStore.historyStatus === 'loading',
)
const stalledCheckError = ref('')
const lastCheckedStalledRuntime = ref<string | null>(null)
const interrupting = ref(false)
const interruptRequested = ref(false)
const compacting = ref(false)
const restoringArchive = computed(() =>
  Boolean(sessionStore.archivingByThreadId[threadId.value]),
)
const pageError = ref('')
const restoring = ref(true)
let hydrationGeneration = 0
const verifiedRoute = ref('')
const routeIdentity = computed(() =>
  JSON.stringify([
    authStore.principal?.subject_id,
    routeHostId.value,
    routeWorkspaceId.value,
    threadId.value,
  ]),
)
const identityVerified = computed(
  () =>
    verifiedRoute.value === routeIdentity.value && hasVerifiedLocalIdentity(),
)
const draftKey = computed(() => {
  const selected = thread.value
  return selected
    ? codexConversationDraftKey(
        selected.owner_subject_id,
        selected.host_id,
        selected.workspace_id,
        selected.upstream_thread_id,
      )
    : ''
})

const timelineFollowState = ref({
  following: true,
  hasNewContent: false,
  hasContent: false,
})

const showScrollToLatestBar = computed(
  () =>
    !timelineFollowState.value.following &&
    timelineFollowState.value.hasContent &&
    !restoring.value,
)

const handleTimelineFollowChange = (payload: {
  following: boolean
  hasNewContent: boolean
  hasContent: boolean
}): void => {
  timelineFollowState.value = payload
}

// C01: 身份未确认时禁用输入并说明原因，确认后解锁
const composerDisabled = computed(
  () => !identityVerified.value || !canUseTools.value || archived.value,
)
const composerDisabledReason = computed(() => {
  if (!identityVerified.value) return '正在核对会话身份与执行权限…'
  if (archived.value) return '会话已归档，恢复后才能继续发送。'
  return '当前账号仅有只读权限，缺少发送消息所需的执行权限。'
})
const submitReason = computed(() => {
  if (composerDisabled.value) return composerDisabledReason.value
  if (interrupting.value || interruptRequested.value) return '正在中断当前执行…'
  if (submitting.value) return '上一条消息正在发送，可以继续起草。'
  if (needsConfirmation.value) return '请先核对上一条消息，草稿会保留。'
  return sessionStore.turnWriteBlockReason || ''
})
const visibleSubmitReason = computed(() => {
  if (!identityVerified.value || submitting.value || interruptRequested.value)
    return ''
  if (
    needsConfirmation.value ||
    composerDisabled.value ||
    !sessionStore.selectedWorkspace?.enabled ||
    sessionStore.selectedWorkspace?.execution_preferences?.applied_state ===
      'blocked'
  )
    return submitReason.value
  return sessionStore.selectedHost?.status === CodexHostStatus.Online
    ? submitReason.value
    : ''
})

const timeline = ref<{
  captureAnchor: () => CodexTimelineScrollAnchor | null
  onCommit: () => void
  restoreReadingAnchor: (anchor: CodexTimelineScrollAnchor) => Promise<void>
  resumeFollowing: () => void
  visibleItemIds: () => string[]
} | null>(null)
const composer = ref<{
  blurInput: () => void
  focusInput: () => void
  restoreSelectionSnapshot: (
    snapshot: CodexComposerSelectionSnapshot,
  ) => Promise<void>
} | null>(null)

const draft = computed({
  get: () =>
    draftKey.value ? (uiStore.draftsByThreadId[draftKey.value] ?? '') : '',
  set: (value: string) => {
    if (!identityVerified.value) return
    uiStore.setDraft(draftKey.value, value)
  },
})

const draftSessionScope = computed<CodexDraftSessionScope | null>(() => {
  if (!identityVerified.value) return null
  const ownerSubjectId = authStore.principal?.subject_id
  if (!ownerSubjectId || !threadId.value) return null
  return { ownerSubjectId, threadId: draftKey.value }
})
const restoredDraftSessionKeys = new Set<string>()

const runtime = computed(() => thread.value?.turn_runtime ?? null)
const latestTurn = computed(() => {
  const turns = Object.values(sessionStore.projection.turnsById).filter(
    (turn) => turn.thread_id === threadId.value,
  )
  return turns.sort((left, right) => {
    const leftAt = left.completed_at ?? left.started_at ?? ''
    const rightAt = right.completed_at ?? right.started_at ?? ''
    return (
      rightAt.localeCompare(leftAt) || right.turn_id.localeCompare(left.turn_id)
    )
  })[0]
})

const turnFailureMessage = computed(() => {
  if (thread.value?.status !== CodexThreadStatus.Failed) return ''
  return latestTurn.value?.error_message || '本轮执行失败，请查看时间线后重试。'
})

const approvalDeliveryStatus = computed<{
  variant: 'warning' | 'danger'
  title: string
  description: string
} | null>(() => {
  const approvals = Object.values(approvalStore.approvalsById)
    .filter(
      (approval) =>
        approval.thread_id === threadId.value &&
        approval.turn_id === runtime.value?.turn_id &&
        (approval.state === CodexApprovalState.Claimed ||
          approval.state === CodexApprovalState.DeliveryFailed),
    )
    .sort((left, right) => right.updated_at.localeCompare(left.updated_at))
  const approval = approvals[0]
  if (!approval) return null
  if (approval.state === CodexApprovalState.DeliveryFailed) {
    return {
      variant: 'danger',
      title: '审批交付失败',
      description: '本机尚未确认收到该审批决策，请在审批中心核对后重试。',
    }
  }
  return {
    variant: 'warning',
    title: '审批决策等待本机应用',
    description: '决策已提交，正在等待本机确认生效。',
  }
})

const stalled = computed(() => isCodexTurnRuntimeStalled(runtime.value))
const lastActivityLabel = computed(() =>
  runtime.value?.last_activity_at
    ? new Date(runtime.value.last_activity_at).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '尚未收到活动记录',
)
const stalledDescription = computed(() => {
  if (resyncing.value) return '长时间未收到任务进展，正在核对当前权威状态。'
  if (stalledCheckError.value) {
    return `未能确认当前状态：${stalledCheckError.value}。已有文件结果仍可查看。`
  }
  return `长时间未收到任务进展，最后活动时间：${lastActivityLabel.value}`
})

const hasCompletedFileChange = computed(() =>
  sessionStore.selectedTimeline.some(
    (item) =>
      item.header.turn_id === thread.value?.active_turn_id &&
      item.detail.kind === CodexTimelineItemKind.Diff &&
      item.header.status === CodexTimelineItemStatus.Completed,
  ),
)

// S05 & S06: 全页仅有一处主要进度提示，状态完全由真实事件驱动
const showPrimaryProgress = computed(
  () => activeTurn.value || interruptRequested.value,
)

const primaryProgressLabel = computed(() => {
  if (interrupting.value || interruptRequested.value) {
    return '正在请求中断本轮，等待本机确认…'
  }
  if (runtime.value?.phase === CodexTurnPhase.AwaitingApproval) {
    return '等待审批处理后继续执行'
  }
  if (runtime.value?.phase === CodexTurnPhase.Stalled) {
    return '正在核对执行状态…'
  }
  if (activeTurn.value && hasCompletedFileChange.value) {
    return '变更已应用，仍在执行中…'
  }
  if (activeTurn.value) return '执行中…'
  return '等待本机确认…'
})

const historyWarning = computed<{
  title: string
  description: string
  canReload: boolean
  canResync: boolean
} | null>(() => {
  if (
    sessionStore.selectedHistoryStatus ===
    CodexThreadHistoryStatus.OmittedTooLarge
  ) {
    return {
      title: '历史记录超出远程读取上限',
      description:
        '完整记录请在本机 Codex 中查看；你仍可继续查看最新状态或发新指令。',
      canReload: false,
      canResync: true,
    }
  }
  if (
    sessionStore.selectedHistoryStatus ===
      CodexThreadHistoryStatus.NotAvailableYet &&
    sessionStore.selectedTimeline.length === 0
  ) {
    return {
      title: '历史正文暂不可读取',
      description: '会话正文尚未在 App Server 中就绪，可稍后重新加载。',
      canReload: true,
      canResync: true,
    }
  }
  return null
})

const historyIncomplete = computed(
  () =>
    Boolean(sessionStore.selectedHistoryCursor) ||
    sessionStore.selectedHistoryStatus !== CodexThreadHistoryStatus.Complete,
)

const isFreshEmptySession = computed(
  () =>
    !restoring.value &&
    identityVerified.value &&
    sessionStore.selectedTimeline.length === 0 &&
    !activeTurn.value &&
    !sessionStore.selectedPendingTurn &&
    !pendingApprovals.value.length &&
    !turnFailureMessage.value &&
    !approvalDeliveryStatus.value &&
    !historyWarning.value &&
    !pageError.value &&
    realtimeStore.historyStatus !== 'failed' &&
    [
      CodexThreadHistoryStatus.Complete,
      CodexThreadHistoryStatus.NotMaterialized,
    ].includes(
      sessionStore.selectedHistoryStatus ??
        CodexThreadHistoryStatus.NotRequested,
    ) &&
    !archived.value,
)

const isCenteredEmptyLayout = computed(() => isFreshEmptySession.value)

/** 详情页与列表页共享筛选查询参数，统一由 session action 隔离旧请求和恢复。 */
const applyRouteFilters = async (reload: boolean): Promise<void> => {
  const searchTerm =
    typeof route.query.search === 'string' ? route.query.search.trim() : ''
  const showArchived = route.query.archived === 'true'
  await sessionStore.applyRouteFilters({ searchTerm, showArchived, reload })
}

/**
 * S05: 提交时立即将原文移入带“发送中”的本地消息，并腾空输入框让用户可立即起草下一条；
 * 保留线程/草稿一致性校验，首条失败绝不覆盖用户已经输入的第二段内容。
 */
const send = async (message: string): Promise<void> => {
  if (submitReason.value || !message.trim()) return
  const key = draftKey.value
  const submittedDraft = draft.value
  const scope = draftSessionScope.value
  pageError.value = ''
  timeline.value?.resumeFollowing?.()
  try {
    const sending = sessionStore.sendMessage(message)
    if (
      sessionStore.selectedSubmissionPhase === 'sending' &&
      draftKey.value === key &&
      draft.value === submittedDraft
    ) {
      uiStore.clearDraft(key)
      if (scope) writeCodexDraftSession(getCodexDraftStorage(), scope, '')
      composer.value?.blurInput()
    }
    await sending
  } catch (error) {
    if (draftKey.value === key && sessionStore.selectedSubmissionPhase !== null)
      pageError.value = normalizeApiError(error).message
  }
}

const reclaimFailedMessage = (clientOperationId: string): void => {
  const failedText = sessionStore.getFailedSubmissionMessage(clientOperationId)
  if (!failedText || !draftKey.value || composerDisabled.value) return
  const currentDraft = draft.value
  // S05: 若用户已经写了第二段内容，不覆盖原草稿，而是无损拼接保留两段
  const merged = currentDraft.trim()
    ? `${failedText}\n\n${currentDraft}`
    : failedText
  if (
    currentDraft !== failedText &&
    !currentDraft.startsWith(`${failedText}\n\n`)
  )
    draft.value = merged
  composer.value?.focusInput()
}

const verifySubmittedStatus = async (): Promise<void> => {
  await resync()
}

const captureTimelineAnchor = (): void => {
  timeline.value?.captureAnchor()
}

/** 审批页返回地址只携带阅读锚点，不携带正文、草稿或权限数据。 */
const captureApprovalReturnAnchor = (): void => {
  approvalReturnAnchor.value = timeline.value?.captureAnchor() ?? null
  void navigateTo(approvalCenterRoute.value)
}

/** 返回会话后清理 URL 中的一次性锚点，避免后续刷新重复恢复旧阅读位置。 */
const restoreApprovalReturnAnchor = async (): Promise<void> => {
  const anchor = routeTimelineAnchor.value
  if (!anchor) return
  const path = route.fullPath
  await nextTick()
  if (path !== route.fullPath || !identityVerified.value) return
  await timeline.value?.restoreReadingAnchor(anchor)
  if (path !== route.fullPath) return
  const query = { ...route.query }
  delete query.timelineAnchorItem
  delete query.timelineAnchorOffset
  await router.replace({ path: route.path, query, hash: route.hash })
}

/** 系统返回会移除面板参数，使用离开前的锚点。深链关闭时只清理本页的临时参数。 */
const restoreContextReturnAnchor = async (
  anchor: CodexTimelineScrollAnchor | null,
): Promise<void> => {
  if (!anchor) return
  const path = route.fullPath
  await nextTick()
  if (path !== route.fullPath || !identityVerified.value) return
  await timeline.value?.restoreReadingAnchor(anchor)
  if (path !== route.fullPath || !routeContextReturnAnchor.value) return
  const query = { ...route.query }
  delete query.contextAnchorItem
  delete query.contextAnchorOffset
  await router.replace({ path: route.path, query, hash: route.hash })
}

const restoreTimelineAnchor = (): void => {
  void nextTick(() => {
    timeline.value?.onCommit()
  })
}

const retryMessage = async (clientOperationId: string): Promise<void> => {
  if (submitReason.value) {
    pageError.value = submitReason.value
    return
  }
  const key = draftKey.value
  pageError.value = ''
  try {
    await sessionStore.retryMessage(clientOperationId)
  } catch (error) {
    if (key === draftKey.value && sessionStore.selectedSubmissionPhase !== null)
      pageError.value = normalizeApiError(error).message
  }
}

const reloadTimelineBody = async (itemId: string): Promise<void> => {
  timeline.value?.captureAnchor()
  pageError.value = ''
  try {
    await sessionStore.reloadTimelineBody(itemId)
    await nextTick()
    timeline.value?.onCommit()
  } catch (error) {
    pageError.value =
      error instanceof Error ? error.message : '已回收内容重新加载失败。'
  }
}

const reloadFullHistory = async (): Promise<void> => {
  if (reloadingHistory.value || !identityVerified.value) return
  const key = draftKey.value
  pageError.value = ''
  const failure = await sessionStore.retrySelectedHistory()
  if (failure && key === draftKey.value) pageError.value = failure
}

const restoreArchivedThread = async (): Promise<void> => {
  if (!thread.value || archiveBlockReason.value || restoringArchive.value)
    return
  const key = draftKey.value
  pageError.value = ''
  try {
    await sessionStore.unarchiveThread(thread.value)
  } catch (error) {
    if (key === draftKey.value)
      pageError.value = normalizeApiError(error).message
  }
}

// C01: 只有当账号与会话身份匹配确认后，才读取并展示缓存草稿
watch(
  draftSessionScope,
  (scope) => {
    if (!import.meta.client || !scope) return
    const key = `${scope.ownerSubjectId}:${scope.threadId}`
    if (restoredDraftSessionKeys.has(key)) return
    restoredDraftSessionKeys.add(key)
    const restoredDraft = readCodexDraftSession(getCodexDraftStorage(), scope)
    if (restoredDraft && !uiStore.draftsByThreadId[scope.threadId]) {
      uiStore.setDraft(scope.threadId, restoredDraft)
    }
  },
  { immediate: true },
)

watch(draft, (value) => {
  if (!import.meta.client || !draftSessionScope.value) return
  const scope = draftSessionScope.value
  const key = `${scope.ownerSubjectId}:${scope.threadId}`
  if (!restoredDraftSessionKeys.has(key)) return
  writeCodexDraftSession(getCodexDraftStorage(), scope, value)
})

// S06: 中断提交后保持锁定，直到收到真实的轮次终止事件（或明确失败）
const interrupt = async (): Promise<void> => {
  if (
    interrupting.value ||
    interruptRequested.value ||
    !canOperate.value ||
    !activeTurn.value ||
    interruptBlockReason.value
  )
    return
  const key = draftKey.value
  const turnId = thread.value?.active_turn_id
  interrupting.value = true
  interruptRequested.value = true
  pageError.value = ''
  try {
    await sessionStore.interruptTurn()
  } catch (error) {
    if (key !== draftKey.value || turnId !== thread.value?.active_turn_id)
      return
    const normalized = normalizeApiError(error)
    if (
      normalized.statusCode >= 400 &&
      normalized.statusCode < 500 &&
      normalized.statusCode !== 408
    )
      interruptRequested.value = false
    pageError.value = normalized.message
  } finally {
    interrupting.value = false
  }
}

watch(
  () => thread.value?.active_turn_id,
  (activeId, previousId) => {
    if (activeId !== previousId) {
      interrupting.value = false
      interruptRequested.value = false
    }
  },
)

const compact = async (): Promise<void> => {
  compacting.value = true
  pageError.value = ''
  try {
    await sessionStore.compactThread()
    await sessionStore.loadThreadSnapshot()
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : '会话压缩失败。'
  } finally {
    compacting.value = false
  }
}

const loadMoreHistory = async (): Promise<void> => {
  timeline.value?.captureAnchor()
  try {
    await sessionStore.loadMoreHistory()
    await nextTick()
    timeline.value?.onCommit()
  } catch (error) {
    pageError.value =
      error instanceof Error ? error.message : '历史记录加载失败。'
  }
}

watch(
  () => sessionStore.selectedTimeline,
  async () => {
    await nextTick()
    sessionStore.evictTimelineBodies(timeline.value?.visibleItemIds() ?? [])
  },
  { flush: 'post' },
)

const resync = async (): Promise<void> => {
  if (resyncing.value) return
  const key = draftKey.value
  resyncing.value = true
  pageError.value = ''
  stalledCheckError.value = ''
  try {
    const requests: Promise<void>[] = [sessionStore.refreshAuthority()]
    if (authStore.canScope(AuthScope.CodexApprove))
      requests.push(approvalStore.load())
    await Promise.all(requests)
    if (key === draftKey.value && needsConfirmation.value)
      await sessionStore.verifyPendingSubmission()
  } catch (error) {
    if (key !== draftKey.value) return
    const message =
      error instanceof Error ? error.message : '会话状态重新同步失败。'
    if (stalled.value) stalledCheckError.value = message
    else pageError.value = message
  } finally {
    resyncing.value = false
  }
}

const openTimelineContext = (
  itemId: string,
  kind: CodexTimelineItemKind,
): void => {
  const view =
    kind === CodexTimelineItemKind.Diff
      ? CodexContextView.Changes
      : kind === CodexTimelineItemKind.Command
        ? CodexContextView.Output
        : CodexContextView.Approvals
  openContextRoute(view, itemId)
}

const openConversationContext = (view: CodexContextView): void => {
  openContextRoute(view)
}

/** 上下文面板状态由 URL 承载，刷新和浏览器前进/后退后仍可恢复当前对象。 */
const openContextRoute = (
  view: CodexContextView,
  selectedItemId: string | null = null,
): void => {
  const returnAnchor = timeline.value?.captureAnchor()
  const query: import('vue-router').LocationQueryRaw = {
    ...route.query,
    context: view,
  }
  delete query.diffFile
  if (selectedItemId) query.contextItem = selectedItemId
  else delete query.contextItem
  if (returnAnchor) {
    query.contextAnchorItem = returnAnchor.itemId
    query.contextAnchorOffset = String(returnAnchor.offset)
  } else {
    delete query.contextAnchorItem
    delete query.contextAnchorOffset
  }
  const target = { path: route.path, query, hash: route.hash }
  if (routeContextView.value) void router.replace(target)
  else void router.push({ ...target, state: { codexPanelPath: route.path } })
}

watch(
  [
    routeContextView,
    routeContextItemId,
    identityVerified,
    routeContextReturnAnchor,
    routeIdentity,
  ],
  (
    [view, itemId, selectionReady, anchor, identity],
    [previousView, , , previousAnchor, previousIdentity],
  ) => {
    if (view && selectionReady) {
      uiStore.openContext(view, itemId)
      return
    }
    uiStore.closeContext()
    if (
      !view &&
      previousView &&
      identity === previousIdentity &&
      selectionReady
    )
      void restoreContextReturnAnchor(anchor ?? previousAnchor ?? null)
  },
  { immediate: true, flush: 'post' },
)

watch(
  [() => route.query.search, () => route.query.archived],
  () =>
    void applyRouteFilters(true).catch((error) => {
      pageError.value = normalizeApiError(error).message
    }),
)

watch(
  [
    stalled,
    () => runtime.value?.turn_id,
    () => runtime.value?.last_activity_at,
    () => runtime.value?.lease_generation,
  ],
  ([isStalled, turnId, lastActivityAt, leaseGeneration]) => {
    if (
      !isStalled ||
      !turnId ||
      !lastActivityAt ||
      leaseGeneration === undefined
    )
      return
    const key = [threadId.value, turnId, lastActivityAt, leaseGeneration].join(
      ':',
    )
    if (lastCheckedStalledRuntime.value === key) return
    lastCheckedStalledRuntime.value = key
    void resync()
  },
  { immediate: true },
)

function hasVerifiedLocalIdentity(): boolean {
  const existingThread = sessionStore.projection.threadsById[threadId.value]
  if (
    !existingThread ||
    !authStore.principal ||
    existingThread.owner_subject_id !== authStore.principal.subject_id ||
    existingThread.upstream_thread_id !== threadId.value ||
    !sessionStore.selectedWorkspace?.enabled ||
    sessionStore.selectedWorkspace.host_id !== existingThread.host_id
  )
    return false
  if (routeHostId.value && existingThread.host_id !== routeHostId.value) {
    return false
  }
  if (
    routeWorkspaceId.value &&
    existingThread.workspace_id !== routeWorkspaceId.value
  ) {
    return false
  }
  return (
    sessionStore.selectedThreadId === threadId.value &&
    sessionStore.selectedHostId === existingThread.host_id &&
    sessionStore.selectedWorkspaceId === existingThread.workspace_id
  )
}

const hydrateConversation = async (): Promise<void> => {
  const generation = ++hydrationGeneration
  const identity = routeIdentity.value
  const current = () =>
    generation === hydrationGeneration && identity === routeIdentity.value
  restoring.value = true
  verifiedRoute.value = hasVerifiedLocalIdentity() ? identity : ''
  pageError.value = ''
  interruptRequested.value = false
  stalledCheckError.value = ''
  timelineFollowState.value = {
    following: true,
    hasNewContent: false,
    hasContent: false,
  }
  try {
    await applyRouteFilters(false)
    if (!current()) return
    if (!identityVerified.value) {
      const restored = await sessionStore.restoreRouteSelection({
        hostId: routeHostId.value,
        workspaceId: routeWorkspaceId.value,
        threadId: threadId.value,
      })
      if (!current()) return
      if (!restored || !hasVerifiedLocalIdentity())
        throw new Error(
          sessionStore.selectionError || '会话身份或项目归属无法确认。',
        )
      verifiedRoute.value = identity
    }
    await nextTick()
    if (!current() || !identityVerified.value) return
    const pendingSelection = uiStore.consumePendingComposerSelection(
      draftKey.value,
    )
    if (pendingSelection)
      void composer.value?.restoreSelectionSnapshot(pendingSelection)
    const requests: Promise<void>[] = []
    if (
      !pendingSelection ||
      sessionStore.selectedHistoryStatus !==
        CodexThreadHistoryStatus.NotMaterialized
    )
      requests.push(sessionStore.loadThreadSnapshot())
    if (authStore.canScope(AuthScope.CodexApprove))
      requests.push(approvalStore.load())
    await Promise.all(requests)
  } catch (error) {
    if (current()) pageError.value = normalizeApiError(error).message
  } finally {
    if (current()) restoring.value = false
  }
  if (current() && identityVerified.value) await restoreApprovalReturnAnchor()
}

watch(routeIdentity, () => void hydrateConversation())
onMounted(() => void hydrateConversation())
onBeforeUnmount(() => {
  hydrationGeneration += 1
  uiStore.closeContext()
})
</script>
