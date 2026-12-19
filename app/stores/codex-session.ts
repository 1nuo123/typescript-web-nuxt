import { useCodexContentStore } from './codex-content'
import { defineStore } from 'pinia'
import { AuthScope } from '~/types/auth'
import type { ApiErrorPayload } from '~/types/api'
import {
  CodexApprovalPolicy,
  CodexCapabilityCode,
  CodexHostCompatibilityState,
  CodexHostStatus,
  CodexSandboxMode,
  type CodexHost,
} from '~/types/codex-host'
import {
  CODEX_TIMELINE_ITEM_SCHEMA_VERSION,
  CodexTimelineItemKind,
  CodexTimelineItemSource,
  CodexTimelineItemStatus,
  type CodexTextTimelineItem,
  type CodexTimelineRenderableItem,
} from '~/types/codex-item'
import {
  CODEX_REALTIME_SCHEMA_VERSION,
  CODEX_REALTIME_STREAM_EPOCH,
  CodexRealtimeEventType,
  type CodexRealtimeConnectionStatus,
  type CodexRealtimeEvent,
} from '~/types/codex-realtime'
import {
  type CodexExecutionOptions,
  type CodexThread,
  CodexThreadHistoryStatus,
} from '~/types/codex-thread'
import type { CodexOperationAccepted } from '~/types/codex-turn'
import {
  WorkspaceSelectionState,
  type CodexWorkspace,
  type CodexWorkspaceExecutionPreferences,
  type CodexWorkspaceExecutionPreferencesResult,
  type CodexWorkspaceExecutionPreferencesUpdate,
} from '~/types/codex-workspace'
import type { CodexTaskRoute } from '~/types/routes'
import { createCodexIdempotencyKey } from '~/services/api/codex-api-client'
import {
  CodexOperationError,
  readCodexOperation,
  waitForCodexOperation,
} from '~/services/api/codex-operations'
import {
  createCodexSessionProjection,
  codexItemKey,
  evictCodexTimelineBodies,
  prependCodexHistoryPage,
  reduceCodexRealtimeBatch,
  replaceCodexTimelineItem,
  replaceCodexHosts,
  replaceCodexThreadsForQuery,
  replaceCodexWorkspacesForHost,
  restoreCodexTimelineBodies,
  upsertCodexTimelineItem,
  type CodexSessionProjection,
} from '~/utils/codex-event-reducer'
import { getFullyCoveredTerminalTurnIds } from '~/utils/codex-snapshot-coverage'
import { validateCodexRealtimeEvent } from '~/utils/codex-event-validator'
import { getCodexRealtimeWriteBlockReason } from '~/utils/codex-realtime-write-guard'
import { filterCodexThreads } from '~/utils/codex-presentation'
import { CodexThreadStatus } from '~/types/codex-thread'

interface PendingCodexThreadStart {
  requestKey: string
  idempotencyKey: string
  operation: CodexOperationAccepted | null
}

export type CodexOptimisticSubmissionPhase =
  | 'sending'
  | 'accepted'
  | 'unconfirmed'
  | 'failed'

interface CreatingCodexThreadScope {
  hostId: string
  workspaceId: string
}

/** 内存中的失败发送记录；只用于用户明确重试，绝不建立离线自动队列。 */
interface CodexTurnSubmission {
  clientOperationId: string
  hostId: string
  threadId: string
  message: string
  execution: CodexExecutionOptions
  activeTurnId: string | null
  workspaceId: string
}

interface CodexInFlightLoad {
  key: string
  promise: Promise<void>
  signal?: AbortSignal
}

let hostsLoadInFlight: Promise<void> | null = null
let hostSelection: {
  hostId: string
  controller: AbortController
  promise: Promise<void>
} | null = null
let workspacesLoadInFlight: CodexInFlightLoad | null = null
let threadsLoadInFlight: CodexInFlightLoad | null = null
let authorityRefreshInFlight: CodexInFlightLoad | null = null
let historyLoadInFlight: CodexInFlightLoad | null = null
let snapshotLoadInFlight: CodexInFlightLoad | null = null
let threadStartInFlight: {
  requestKey: string
  promise: Promise<CodexThread | null>
} | null = null
let sessionLoadGeneration = 0
let routeSelectionGeneration = 0

interface CodexSessionStoreState {
  projection: CodexSessionProjection
  selectedHostId: string | null
  selectedWorkspaceId: string | null
  selectedThreadId: string | null
  workspaceSelectionState: WorkspaceSelectionState
  selectionError: string | null
  loading: boolean
  threadsLoading: boolean
  createdThreadId: string | null
  archivingByThreadId: Record<string, boolean>
  submittingByThreadId: Record<string, CodexTurnSubmission>
  threadQueryWorkspaceId: string | null
  pendingTurnByThreadId: Record<string, CodexOperationAccepted>
  failedTurnByOperationId: Record<string, CodexTurnSubmission>
  optimisticPhaseByOperationId: Record<string, CodexOptimisticSubmissionPhase>
  confirmationRequiredOperationIds: string[]
  pendingThreadStart: PendingCodexThreadStart | null
  creatingThread: boolean
  creatingThreadScope: CreatingCodexThreadScope | null
  threadCreateError: string | null
  resumedThreadIds: string[]
  lastError: ApiErrorPayload | null
  threadSearchTerm: string
  showArchivedThreads: boolean
  threadNextCursor: string | null
  threadLoadRequestId: number
  snapshotRecoveryInFlight: boolean
  snapshotRecoveryKey: string | null
  snapshotReplayBuffer: CodexRealtimeEvent[]
  snapshotRecoveryGeneration: number
}

const compareDescending = (left: string, right: string): number =>
  right.localeCompare(left)

const sortWorkspaces = (items: CodexWorkspace[]): CodexWorkspace[] =>
  [...items].sort((left, right) => {
    if (left.is_pinned !== right.is_pinned) return left.is_pinned ? -1 : 1
    const updatedOrder = compareDescending(left.updated_at, right.updated_at)
    if (updatedOrder !== 0) return updatedOrder
    return compareDescending(left.workspace_id, right.workspace_id)
  })

const sortThreads = (items: CodexThread[]): CodexThread[] =>
  [...items].sort((left, right) => {
    if (left.is_pinned !== right.is_pinned) return left.is_pinned ? -1 : 1
    const recencyOrder = compareDescending(left.recency_at, right.recency_at)
    if (recencyOrder !== 0) return recencyOrder
    const createdOrder = compareDescending(left.created_at, right.created_at)
    if (createdOrder !== 0) return createdOrder
    return compareDescending(left.upstream_thread_id, right.upstream_thread_id)
  })

const buildThreadStartRequestKey = (
  hostId: string,
  workspaceId: string,
  execution: CodexExecutionOptions,
): string => JSON.stringify(['thread.start', hostId, workspaceId, execution])

const buildSnapshotRecoveryKey = (
  generation: number,
  hostId: string,
  threadId: string,
): string => JSON.stringify([generation, hostId, threadId])

const historyReadControllers = new Set<AbortController>()

const DEFAULT_CODEX_EXECUTION_OPTIONS: CodexExecutionOptions = {
  model: null,
  reasoning_effort: null,
  sandbox_mode: CodexSandboxMode.WorkspaceWrite,
  approval_policy: CodexApprovalPolicy.Untrusted,
}

const isDefiniteRejection = (error: unknown): boolean => {
  const code = (error as ApiErrorPayload | null)?.statusCode
  return Boolean(code && code >= 400 && code < 500 && code !== 408)
}

/**
 * 发送资格只由连接状态机决定，不能由页面是否可见或 socket 到达时间推断。
 *
 * 返回值可直接用于 UI 提示和 action 边界拦截，保证快捷键、失败重试和未来调用方
 * 共享同一语义；离线时绝不创建本地待发送队列。
 */
export const getCodexTurnSubmissionBlockReason = (
  status: CodexRealtimeConnectionStatus,
  host?: CodexHost | null,
): string | null =>
  getCodexRealtimeWriteBlockReason(status, 'turn_submission', host)

/** 将已由服务端授权收敛的工作区偏好转换为创建或继续会话所需的执行字段。 */
const toCodexExecutionOptions = (
  preferences: CodexWorkspaceExecutionPreferences | null | undefined,
): CodexExecutionOptions =>
  preferences
    ? {
        model: preferences.requested?.model ?? null,
        reasoning_effort: preferences.requested?.reasoning_effort ?? null,
        sandbox_mode: preferences.sandbox_mode,
        approval_policy: preferences.approval_policy,
      }
    : { ...DEFAULT_CODEX_EXECUTION_OPTIONS }

const isReplayForFullyCoveredTerminalTurn = (
  fullyCoveredTerminalTurnIds: ReadonlySet<string>,
  event: CodexRealtimeEvent,
): boolean => {
  let turnId: string | null
  switch (event.detail.kind) {
    case CodexRealtimeEventType.TurnStarted:
    case CodexRealtimeEventType.TurnCompleted:
    case CodexRealtimeEventType.TurnFailed:
    case CodexRealtimeEventType.TurnInterrupted:
      turnId = event.detail.turn.turn_id
      break
    case CodexRealtimeEventType.ItemUpsert:
      turnId = event.detail.item.header.turn_id
      break
    case CodexRealtimeEventType.TurnPlanUpdated:
    case CodexRealtimeEventType.TurnDiffUpdated:
    case CodexRealtimeEventType.ItemDelta:
      turnId = event.detail.turn_id
      break
    default:
      return false
  }
  return turnId !== null && fullyCoveredTerminalTurnIds.has(turnId)
}

export const useCodexSessionStore = defineStore('codex-session', {
  state: (): CodexSessionStoreState => ({
    projection: createCodexSessionProjection(),
    selectedHostId: null,
    selectedWorkspaceId: null,
    selectedThreadId: null,
    workspaceSelectionState: WorkspaceSelectionState.Missing,
    selectionError: null,
    loading: false,
    threadsLoading: false,
    createdThreadId: null,
    archivingByThreadId: {},
    submittingByThreadId: {},
    threadQueryWorkspaceId: null,
    pendingTurnByThreadId: {},
    failedTurnByOperationId: {},
    optimisticPhaseByOperationId: {},
    confirmationRequiredOperationIds: [],
    pendingThreadStart: null,
    creatingThread: false,
    creatingThreadScope: null,
    threadCreateError: null,
    resumedThreadIds: [],
    lastError: null,
    threadSearchTerm: '',
    showArchivedThreads: false,
    threadNextCursor: null,
    threadLoadRequestId: 0,
    snapshotRecoveryInFlight: false,
    snapshotRecoveryKey: null,
    snapshotReplayBuffer: [],
    snapshotRecoveryGeneration: 0,
  }),
  getters: {
    hosts(state): CodexHost[] {
      return Object.values(state.projection.hostsById)
    },
    selectedHost(state): CodexHost | null {
      return state.selectedHostId
        ? (state.projection.hostsById[state.selectedHostId] ?? null)
        : null
    },
    workspaces(state): CodexWorkspace[] {
      const items = Object.values(state.projection.workspacesById)
      return sortWorkspaces(
        items.filter((workspace) => workspace.host_id === state.selectedHostId),
      )
    },
    selectedWorkspace(state): CodexWorkspace | null {
      return state.selectedWorkspaceId
        ? (state.projection.workspacesById[state.selectedWorkspaceId] ?? null)
        : null
    },
    /** 执行参数始终派生自当前项目，路由恢复和实时更新不维护第二份状态。 */
    executionOptions(): CodexExecutionOptions {
      return toCodexExecutionOptions(
        this.selectedWorkspace?.execution_preferences,
      )
    },
    threads(state): CodexThread[] {
      return sortThreads(
        filterCodexThreads(Object.values(state.projection.threadsById), {
          hostId: state.selectedHostId,
          archived: state.showArchivedThreads,
          searchTerm: state.threadSearchTerm,
          workspaceId: state.selectedWorkspaceId,
        }),
      )
    },
    /** F01: 移动端全主机分组视图与桌面共享同一套筛选逻辑，只是 workspaceId 传空。 */
    filteredHostThreads(state): CodexThread[] {
      return sortThreads(
        filterCodexThreads(Object.values(state.projection.threadsById), {
          hostId: state.selectedHostId,
          archived: state.showArchivedThreads,
          searchTerm: state.threadSearchTerm,
          workspaceId: null,
        }),
      )
    },
    hostThreads(state): CodexThread[] {
      return sortThreads(
        Object.values(state.projection.threadsById).filter(
          (thread) => thread.host_id === state.selectedHostId,
        ),
      )
    },
    selectedThread(state): CodexThread | null {
      return state.selectedThreadId
        ? (state.projection.threadsById[state.selectedThreadId] ?? null)
        : null
    },
    selectedTimeline(state): CodexTimelineRenderableItem[] {
      if (!state.selectedThreadId) return []
      return (
        state.projection.timelineItemsByThread[state.selectedThreadId] ?? []
      )
    },
    selectedHistoryStatus(state): CodexThreadHistoryStatus | null {
      if (!state.selectedThreadId) return null
      return (
        state.projection.historyStatusByThread[state.selectedThreadId] ?? null
      )
    },
    selectedHistoryCursor(state): string | null {
      if (!state.selectedThreadId) return null
      return (
        state.projection.historyCursorByThread[state.selectedThreadId] ?? null
      )
    },
    turnWriteBlockReason(): string | null {
      const reason = getCodexTurnSubmissionBlockReason(
        useCodexRealtimeStore().status,
        this.selectedHost,
      )
      if (reason) return reason
      if (
        !this.selectedThread ||
        this.selectedThread.host_id !== this.selectedHostId ||
        this.selectedThread.workspace_id !== this.selectedWorkspaceId
      )
        return '正在确认会话与项目，请稍候。'
      if (this.selectedThread.archived) return '已归档会话不能发送新消息。'
      if (this.archivingByThreadId[this.selectedThread.upstream_thread_id])
        return '正在更新会话归档状态。'
      if (!this.selectedWorkspace?.enabled) return '当前项目已停用或不可用。'
      if (this.selectedHost?.status !== CodexHostStatus.Online)
        return '当前电脑不可用。'
      if (
        this.selectedThread.active_turn_id &&
        !this.selectedHost.capabilities.items.some(
          (item) => item.code === CodexCapabilityCode.TurnSteer,
        )
      )
        return '电脑暂不支持追加指令，请等本轮结束。'
      const auth = useAuthStore()
      if (
        ![
          AuthScope.CodexOperate,
          AuthScope.CodexFiles,
          AuthScope.CodexTerminal,
        ].every((scope) => auth.canScope(scope))
      )
        return '当前账号缺少发送消息所需的权限。'
      if (
        this.selectedWorkspace.execution_preferences?.applied_state ===
        'blocked'
      )
        return (
          this.selectedWorkspace.execution_preferences.error ||
          '本机已限制当前运行设置，请先调整。'
        )
      return null
    },
    selectedSubmissionPhase(state): CodexOptimisticSubmissionPhase | null {
      if (!state.selectedThreadId) return null
      const submission = state.submittingByThreadId[state.selectedThreadId]
      if (!submission || submission.hostId !== state.selectedHostId) return null
      return (
        state.optimisticPhaseByOperationId[submission.clientOperationId] ?? null
      )
    },
    createThreadBlockReason(): string | null {
      const auth = useAuthStore()
      if (
        ![
          AuthScope.CodexOperate,
          AuthScope.CodexFiles,
          AuthScope.CodexTerminal,
        ].every((scope) => auth.canScope(scope))
      )
        return '当前账号缺少创建会话所需的执行权限。'
      if (
        !this.selectedWorkspace?.enabled ||
        this.selectedWorkspace.host_id !== this.selectedHostId
      )
        return '请先选择可用项目。'
      if (
        this.selectedWorkspace.execution_preferences?.applied_state ===
        'blocked'
      )
        return (
          this.selectedWorkspace.execution_preferences.error ||
          '本机已限制当前运行设置，请先调整。'
        )
      if (
        this.selectedHost?.status !== CodexHostStatus.Online ||
        this.selectedHost.compatibility.state !==
          CodexHostCompatibilityState.Compatible ||
        !this.selectedHost.capabilities.items.some(
          (item) => item.code === CodexCapabilityCode.ThreadStart,
        )
      )
        return '当前电脑尚未就绪，暂时无法新建会话。'
      return null
    },
    selectedPendingTurn(state): CodexOperationAccepted | null {
      if (!state.selectedThreadId) return null
      return state.pendingTurnByThreadId[state.selectedThreadId] ?? null
    },
  },
  actions: {
    invalidateSnapshotRecovery(): void {
      useCodexContentStore().clear()
      for (const controller of historyReadControllers) controller.abort()
      historyReadControllers.clear()
      const buffered = this.snapshotReplayBuffer
      this.snapshotRecoveryGeneration += 1
      this.snapshotRecoveryInFlight = false
      this.snapshotRecoveryKey = null
      this.snapshotReplayBuffer = []
      snapshotLoadInFlight = null
      if (buffered.length)
        this.applyRealtimeBatch(buffered, { bypassSnapshotRecovery: true })
    },

    invalidateResumedThreadsForHost(hostId: string): void {
      this.resumedThreadIds = this.resumedThreadIds.filter(
        (threadId) => this.projection.threadsById[threadId]?.host_id !== hostId,
      )
    },

    async loadHosts(): Promise<void> {
      if (hostsLoadInFlight) return hostsLoadInFlight
      const generation = sessionLoadGeneration
      this.loading = true
      this.lastError = null
      const request = (async (): Promise<void> => {
        const collection = await createCodexHostsClient().list()
        if (generation !== sessionLoadGeneration) return
        for (const host of collection.items) {
          const previous = this.projection.hostsById[host.host_id]
          if (
            previous?.capabilities.app_server_instance_id !==
            host.capabilities.app_server_instance_id
          ) {
            this.invalidateResumedThreadsForHost(host.host_id)
          }
        }
        this.projection = replaceCodexHosts(this.projection, collection.items)
        this.reconcileSelections()
      })()
      hostsLoadInFlight = request
      try {
        await request
      } catch (error) {
        if (generation === sessionLoadGeneration) {
          this.lastError = error as ApiErrorPayload
        }
        throw error
      } finally {
        if (hostsLoadInFlight === request) hostsLoadInFlight = null
        this.loading = false
      }
    },

    prepareHostSelection(hostId: string): void {
      if (this.selectedHostId === hostId) return
      this.invalidateSnapshotRecovery()
      this.projection = {
        ...createCodexSessionProjection(),
        hostsById: this.projection.hostsById,
        workspacesById: this.projection.workspacesById,
      }
      this.resumedThreadIds = []
      this.createdThreadId = null
      this.threadNextCursor = null
      this.threadLoadRequestId += 1
      threadsLoadInFlight = null
      this.threadsLoading = false
      this.pendingThreadStart = null
      this.creatingThread = false
      this.creatingThreadScope = null
      this.threadCreateError = null
    },

    async selectHost(hostId: string): Promise<void> {
      if (hostSelection?.hostId === hostId) return hostSelection.promise
      routeSelectionGeneration += 1
      hostSelection?.controller.abort()
      const controller = new AbortController()
      const signal = controller.signal
      const request = (async () => {
        try {
          await createCodexHostsClient().activate(hostId, signal)
          signal.throwIfAborted()
          await this.loadHosts()
          signal.throwIfAborted()
          const preservedWorkspaceId =
            this.selectedHostId === hostId ? this.selectedWorkspaceId : null
          this.prepareHostSelection(hostId)
          this.selectedHostId = hostId
          this.selectedWorkspaceId = preservedWorkspaceId
          this.selectedThreadId = null
          this.selectionError = null
          this.workspaceSelectionState = WorkspaceSelectionState.Loading
          await this.loadWorkspaces()
          signal.throwIfAborted()
          const workspaceId =
            preservedWorkspaceId ??
            this.workspaces.find((workspace) => workspace.enabled)
              ?.workspace_id ??
            null
          if (workspaceId) {
            this.restoreWorkspace(workspaceId)
            await this.loadThreads(workspaceId)
            signal.throwIfAborted()
          } else this.workspaceSelectionState = WorkspaceSelectionState.Missing
        } catch (error) {
          if (!signal.aborted) {
            this.selectionError =
              (error as ApiErrorPayload).message || '电脑切换失败，请重试。'
          }
          throw error
        }
      })()
      hostSelection = { hostId, controller, promise: request }
      try {
        await request
      } finally {
        if (hostSelection?.controller === controller) hostSelection = null
      }
    },

    async loadWorkspaces(): Promise<void> {
      if (!this.selectedHostId) return
      const hostId = this.selectedHostId
      if (workspacesLoadInFlight?.key === hostId) {
        return workspacesLoadInFlight.promise
      }
      const generation = sessionLoadGeneration
      const request = (async (): Promise<void> => {
        const collection = await createCodexWorkspacesClient().list(hostId)
        if (
          generation !== sessionLoadGeneration ||
          hostId !== this.selectedHostId
        ) {
          return
        }
        this.projection = replaceCodexWorkspacesForHost(
          this.projection,
          hostId,
          collection.items,
        )
        this.reconcileSelections()
      })()
      workspacesLoadInFlight = { key: hostId, promise: request }
      try {
        await request
      } finally {
        if (workspacesLoadInFlight?.promise === request) {
          workspacesLoadInFlight = null
        }
      }
    },

    async updateWorkspaceIsolation(
      workspace: CodexWorkspace,
      enabled: boolean,
    ): Promise<void> {
      const updated = await createCodexWorkspacesClient().update(
        workspace.host_id,
        workspace.workspace_id,
        {
          worktree_policy: {
            ...workspace.worktree_policy,
            enabled,
          },
        },
      )
      this.projection.workspacesById[updated.workspace_id] = updated
    },

    async updateWorkspacePin(
      workspace: CodexWorkspace,
      isPinned: boolean,
    ): Promise<void> {
      const updated = await createCodexWorkspacesClient().update(
        workspace.host_id,
        workspace.workspace_id,
        { is_pinned: isPinned },
      )
      this.projection.workspacesById[updated.workspace_id] = updated
    },

    async loadWorkspaceExecutionPreferences(): Promise<CodexWorkspaceExecutionPreferencesResult | null> {
      const hostId = this.selectedHostId
      const workspaceId = this.selectedWorkspaceId
      if (!hostId || !workspaceId) return null
      const result =
        await createCodexWorkspacesClient().readExecutionPreferences(
          hostId,
          workspaceId,
        )
      if (
        hostId !== this.selectedHostId ||
        workspaceId !== this.selectedWorkspaceId
      ) {
        return null
      }
      this.applyExecutionPreferencesResult(result)
      return result
    },

    async updateWorkspaceExecutionPreferences(
      request: CodexWorkspaceExecutionPreferencesUpdate,
      context: { hostId: string; workspaceId: string },
    ): Promise<CodexWorkspaceExecutionPreferencesResult> {
      const { hostId, workspaceId } = context
      if (!hostId || !workspaceId) {
        throw new Error('更新执行偏好前必须选择主机和项目。')
      }
      const result =
        await createCodexWorkspacesClient().updateExecutionPreferences(
          hostId,
          workspaceId,
          request,
        )
      if (
        hostId === this.selectedHostId &&
        workspaceId === this.selectedWorkspaceId
      ) {
        this.applyExecutionPreferencesResult(result)
      }
      return result
    },

    applyExecutionPreferencesResult(
      result: CodexWorkspaceExecutionPreferencesResult,
    ): void {
      const workspace = this.projection.workspacesById[result.workspace_id]
      if (workspace) {
        this.projection.workspacesById[result.workspace_id] = {
          ...workspace,
          execution_preferences: result.effective_preferences,
        }
      }
    },

    async loadThreads(workspaceId?: string | null): Promise<void> {
      const targetWorkspaceId =
        workspaceId === undefined ? this.selectedWorkspaceId : workspaceId
      if (!this.selectedHostId) return
      const hostId = this.selectedHostId
      const requestKey = JSON.stringify([
        hostId,
        targetWorkspaceId,
        this.showArchivedThreads,
        this.threadSearchTerm,
      ])
      if (threadsLoadInFlight?.key === requestKey) {
        return threadsLoadInFlight.promise
      }
      const requestId = this.threadLoadRequestId + 1
      this.threadLoadRequestId = requestId
      this.threadQueryWorkspaceId = targetWorkspaceId
      this.threadNextCursor = null
      const prior = { ...this.projection.threadsById }
      const generation = sessionLoadGeneration
      const archived = this.showArchivedThreads
      const searchTerm = this.threadSearchTerm
      this.threadsLoading = true
      const request = (async (): Promise<void> => {
        const collection = await createCodexThreadsClient().list(hostId, {
          workspace_id: targetWorkspaceId,
          archived,
          search_term: searchTerm || null,
        })
        if (
          generation !== sessionLoadGeneration ||
          requestId !== this.threadLoadRequestId ||
          hostId !== this.selectedHostId ||
          (targetWorkspaceId !== null &&
            targetWorkspaceId !== this.selectedWorkspaceId) ||
          archived !== this.showArchivedThreads ||
          searchTerm !== this.threadSearchTerm
        ) {
          return
        }
        // A list is one page of one query. Preserve an open deep link, unresolved
        // sends and thread updates delivered after this request started.
        const byId = new Map(
          collection.items.map((thread) => [thread.upstream_thread_id, thread]),
        )
        for (const [id, thread] of Object.entries(
          this.projection.threadsById,
        )) {
          if (thread.host_id !== hostId) continue
          if (
            prior[id] !== thread ||
            (!byId.has(id) &&
              (id === this.selectedThreadId ||
                id === this.createdThreadId ||
                this.submittingByThreadId[id] ||
                this.projection.timelineItemsByThread[id]?.some((item) =>
                  item.header.item_id.startsWith('local-'),
                )))
          )
            byId.set(id, thread)
        }
        this.projection = replaceCodexThreadsForQuery(
          this.projection,
          {
            hostId,
            workspaceId: targetWorkspaceId ?? null,
            archived,
            searchTerm,
          },
          [...byId.values()],
        )
        this.threadNextCursor = collection.next_cursor
        this.reconcileSelections()
      })()
      threadsLoadInFlight = { key: requestKey, promise: request }
      try {
        await request
      } finally {
        if (threadsLoadInFlight?.promise === request) {
          threadsLoadInFlight = null
          this.threadsLoading = false
        }
      }
    },

    async setThreadSearchTerm(
      searchTerm: string,
      workspaceId?: string | null,
    ): Promise<void> {
      await this.applyRouteFilters({
        searchTerm,
        showArchived: this.showArchivedThreads,
        workspaceId,
      })
    },

    async loadMoreThreads(workspaceIdOverride?: string | null): Promise<void> {
      const hostId = this.selectedHostId
      const cursor = this.threadNextCursor
      if (!hostId || !cursor || threadsLoadInFlight) return
      const generation = sessionLoadGeneration
      const requestId = this.threadLoadRequestId
      const workspaceId =
        workspaceIdOverride === undefined
          ? this.selectedWorkspaceId
          : workspaceIdOverride
      if (workspaceId !== this.threadQueryWorkspaceId) return
      const prior = { ...this.projection.threadsById }
      const archived = this.showArchivedThreads
      const searchTerm = this.threadSearchTerm
      const request = (async () => {
        const collection = await createCodexThreadsClient().list(hostId, {
          workspace_id: workspaceId,
          archived,
          search_term: searchTerm || null,
          cursor,
        })
        if (
          generation !== sessionLoadGeneration ||
          requestId !== this.threadLoadRequestId ||
          hostId !== this.selectedHostId ||
          workspaceId !== this.threadQueryWorkspaceId ||
          (workspaceId !== null && workspaceId !== this.selectedWorkspaceId) ||
          archived !== this.showArchivedThreads ||
          searchTerm !== this.threadSearchTerm
        )
          return
        this.projection = {
          ...this.projection,
          threadsById: {
            ...this.projection.threadsById,
            ...Object.fromEntries(
              collection.items
                .filter(
                  (thread) =>
                    prior[thread.upstream_thread_id] ===
                    this.projection.threadsById[thread.upstream_thread_id],
                )
                .map((thread) => [thread.upstream_thread_id, thread]),
            ),
          },
        }
        this.threadNextCursor = collection.next_cursor
      })()
      threadsLoadInFlight = { key: cursor, promise: request }
      try {
        await request
      } finally {
        if (threadsLoadInFlight?.promise === request) threadsLoadInFlight = null
      }
    },

    async setArchivedThreadsVisible(visible: boolean): Promise<void> {
      await this.applyRouteFilters({
        searchTerm: this.threadSearchTerm,
        showArchived: visible,
        workspaceId: this.selectedWorkspaceId,
      })
    },

    async applyRouteFilters(input: {
      searchTerm: string
      showArchived: boolean
      workspaceId?: string | null
      reload?: boolean
    }): Promise<void> {
      const searchTerm = input.searchTerm.trim()
      const showArchived = Boolean(input.showArchived)
      const changed =
        searchTerm !== this.threadSearchTerm ||
        showArchived !== this.showArchivedThreads
      if (!changed) return
      this.threadLoadRequestId += 1
      threadsLoadInFlight = null
      this.threadsLoading = false
      this.threadSearchTerm = searchTerm
      this.showArchivedThreads = showArchived
      this.threadNextCursor = null
      if ((input.reload ?? true) && this.selectedHostId) {
        await this.loadThreads(
          input.workspaceId === undefined
            ? this.selectedWorkspaceId
            : input.workspaceId,
        )
      }
    },

    async renameThread(
      thread: CodexThread,
      displayName: string,
    ): Promise<void> {
      const normalizedTitle = displayName.trim()
      if (!normalizedTitle) throw new Error('会话标题不能为空。')
      try {
        const accepted = await createCodexThreadsClient().rename(
          thread.host_id,
          thread.upstream_thread_id,
          { display_name: normalizedTitle },
        )
        await waitForCodexOperation(thread.host_id, accepted)
      } finally {
        await this.loadThreads()
      }
    },

    async updateThreadPin(
      thread: CodexThread,
      isPinned: boolean,
    ): Promise<void> {
      const updated = await createCodexThreadsClient().updatePin(
        thread.host_id,
        thread.upstream_thread_id,
        { is_pinned: isPinned },
      )
      this.projection.threadsById[updated.upstream_thread_id] = updated
    },

    async archiveThread(
      thread: CodexThread,
      reloadWorkspaceId?: string | null,
    ): Promise<void> {
      return this.setThreadArchived(thread, true, reloadWorkspaceId)
    },

    async unarchiveThread(
      thread: CodexThread,
      reloadWorkspaceId?: string | null,
    ): Promise<void> {
      return this.setThreadArchived(thread, false, reloadWorkspaceId)
    },

    archiveBlockReasonFor(thread: CodexThread): string | null {
      const action = thread.archived ? '恢复' : '归档'
      const capability = thread.archived
        ? CodexCapabilityCode.ThreadUnarchive
        : CodexCapabilityCode.ThreadArchive
      if (!useAuthStore().canScope(AuthScope.CodexOperate))
        return `当前账号只有只读权限，无法${action}。`
      const host = this.selectedHost
      if (
        host?.host_id !== thread.host_id ||
        host.status !== CodexHostStatus.Online
      )
        return `请在原电脑上线后${action}。`
      if (
        host.compatibility.state !== CodexHostCompatibilityState.Compatible ||
        !host.capabilities.items.some((item) => item.code === capability)
      )
        return `当前电脑不支持${action}。`
      return null
    },

    async setThreadArchived(
      thread: CodexThread,
      archived: boolean,
      reloadWorkspaceId?: string | null,
    ): Promise<void> {
      if (reloadWorkspaceId === undefined)
        reloadWorkspaceId = this.threadQueryWorkspaceId
      const id = thread.upstream_thread_id
      const hostId = thread.host_id
      if (this.archivingByThreadId[id] || thread.archived === archived) return
      const reason = this.archiveBlockReasonFor(thread)
      if (reason) throw new Error(reason)
      const generation = sessionLoadGeneration
      this.archivingByThreadId[id] = true
      try {
        const client = createCodexThreadsClient()
        const accepted = await (archived ? client.archive : client.unarchive)(
          hostId,
          id,
        )
        await waitForCodexOperation(hostId, accepted)
        if (
          generation !== sessionLoadGeneration ||
          this.selectedHostId !== hostId
        )
          return
        const current = this.projection.threadsById[id]
        if (current?.host_id === hostId && current.archived !== archived) {
          this.projection.threadsById[id] = {
            ...current,
            archived,
            status: archived
              ? CodexThreadStatus.Archived
              : CodexThreadStatus.Unknown,
          }
        }
        if (reloadWorkspaceId !== this.threadQueryWorkspaceId) return
        try {
          await this.loadThreads(reloadWorkspaceId)
        } catch (error) {
          if (generation === sessionLoadGeneration)
            this.lastError = error as ApiErrorPayload
        }
      } finally {
        if (generation === sessionLoadGeneration)
          Reflect.deleteProperty(this.archivingByThreadId, id)
      }
    },

    /**
     * S01 & S02: 统一所有“新建会话”入口的单飞创建流程。
     * 首次请求发出前同步标忙；复用既有 pendingThreadStart 与幂等键；
     * 切换主机或项目后旧结果不把用户带回旧项目。
     */
    async createThread(): Promise<CodexOperationAccepted> {
      const hostId = this.selectedHostId
      const workspaceId = this.selectedWorkspaceId
      if (!hostId || !workspaceId)
        throw new Error('创建会话前请先选择电脑和项目。')
      const execution = this.executionOptions
      const requestKey = buildThreadStartRequestKey(
        hostId,
        workspaceId,
        execution,
      )
      if (this.pendingThreadStart?.requestKey !== requestKey) {
        this.pendingThreadStart = {
          requestKey,
          idempotencyKey: createCodexIdempotencyKey(),
          operation: null,
        }
      }
      const pending = this.pendingThreadStart
      if (pending.operation) return pending.operation
      const accepted = await createCodexThreadsClient().create(
        hostId,
        { workspace_id: workspaceId, execution },
        pending.idempotencyKey,
      )
      if (this.pendingThreadStart?.idempotencyKey === pending.idempotencyKey)
        this.pendingThreadStart = { ...pending, operation: accepted }
      return accepted
    },

    async startUnifiedThreadCreation(scope?: {
      hostId?: string | null
      workspaceId?: string | null
    }): Promise<CodexThread | null> {
      const hostId = scope?.hostId ?? this.selectedHostId
      const workspaceId = scope?.workspaceId ?? this.selectedWorkspaceId
      if (!hostId || !workspaceId) {
        throw new Error('创建会话前请先选择电脑和项目。')
      }
      const blocked = this.createThreadBlockReason
      if (
        blocked ||
        hostId !== this.selectedHostId ||
        workspaceId !== this.selectedWorkspaceId
      ) {
        this.threadCreateError = blocked || '当前项目已切换，请重新选择。'
        this.creatingThreadScope = { hostId, workspaceId }
        throw new Error(this.threadCreateError)
      }
      const execution = this.executionOptions
      const requestKey = buildThreadStartRequestKey(
        hostId,
        workspaceId,
        execution,
      )
      if (
        threadStartInFlight &&
        this.creatingThreadScope?.hostId === hostId &&
        this.creatingThreadScope.workspaceId === workspaceId
      ) {
        return threadStartInFlight.promise
      }

      // 发出首个网络请求前同步标忙，确保所有入口立即同步显示加载态
      this.createdThreadId = null
      this.creatingThread = true
      this.creatingThreadScope = { hostId, workspaceId }
      this.threadCreateError = null
      const generation = sessionLoadGeneration

      const isCurrent = () =>
        generation === sessionLoadGeneration &&
        this.creatingThreadScope?.hostId === hostId &&
        this.creatingThreadScope?.workspaceId === workspaceId &&
        this.pendingThreadStart?.requestKey === requestKey
      const request = (async (): Promise<CodexThread | null> => {
        try {
          const accepted = await this.createThread()
          if (!isCurrent()) return null
          const operation = await waitForCodexOperation(hostId, accepted)
          if (!isCurrent()) return null
          if (!operation.thread_id)
            throw new Error('创建结果缺少会话身份，请重新核对操作。')
          const snapshot = await createCodexThreadsClient().read(
            hostId,
            operation.thread_id,
          )
          if (!isCurrent()) return null
          const thread = snapshot.thread
          if (
            thread.host_id !== hostId ||
            thread.workspace_id !== workspaceId ||
            thread.upstream_thread_id !== operation.thread_id
          )
            throw new Error('新会话与原项目不匹配，请重新核对。')
          this.pendingThreadStart = null
          if (
            this.selectedHostId !== hostId ||
            this.selectedWorkspaceId !== workspaceId
          )
            return null
          this.projection.threadsById[operation.thread_id] = thread
          this.projection.historyStatusByThread[operation.thread_id] =
            snapshot.history_status
          // Only the compose page may select and navigate. A late response on
          // another route must never change the current conversation.
          this.createdThreadId = operation.thread_id
          return thread
        } catch (error) {
          if (isCurrent()) {
            if (
              (error instanceof CodexOperationError && error.rejected) ||
              (!this.pendingThreadStart?.operation &&
                isDefiniteRejection(error))
            )
              this.pendingThreadStart = null
            this.threadCreateError =
              (error as ApiErrorPayload)?.message || '新建会话失败，请重试。'
          }
          throw error
        } finally {
          if (
            threadStartInFlight?.requestKey === requestKey &&
            generation === sessionLoadGeneration
          ) {
            threadStartInFlight = null
            this.creatingThread = false
          }
        }
      })()
      threadStartInFlight = { requestKey, promise: request }
      return request
    },

    selectWorkspace(workspaceId: string): void {
      routeSelectionGeneration += 1
      this.restoreWorkspace(workspaceId)
    },

    restoreWorkspace(workspaceId: string): boolean {
      const workspace = this.projection.workspacesById[workspaceId]
      const selectionWillChange =
        this.selectedWorkspaceId !== workspaceId ||
        this.selectedThread?.workspace_id !== workspaceId
      if (selectionWillChange) this.invalidateSnapshotRecovery()
      if (!workspace || workspace.host_id !== this.selectedHostId) {
        this.selectedWorkspaceId = null
        this.selectedThreadId = null
        this.workspaceSelectionState = WorkspaceSelectionState.Missing
        this.selectionError = '请求的项目不存在或当前账号不可见。'
        return false
      }
      if (!workspace.enabled) {
        this.selectedWorkspaceId = null
        this.selectedThreadId = null
        this.workspaceSelectionState = WorkspaceSelectionState.Revoked
        this.selectionError = '请求的项目已停用或撤销。'
        return false
      }
      this.selectedWorkspaceId = workspaceId
      this.workspaceSelectionState = WorkspaceSelectionState.Resolved
      this.selectionError = null
      const selectedThread = this.selectedThread
      if (selectedThread?.workspace_id !== workspaceId) {
        this.selectedThreadId = null
      }
      return true
    },

    selectThread(threadId: string): void {
      routeSelectionGeneration += 1
      if (this.selectedThreadId !== threadId) this.invalidateSnapshotRecovery()
      this.selectedThreadId = threadId
      const thread = this.projection.threadsById[threadId]
      if (thread) {
        this.selectedHostId = thread.host_id
        this.selectedWorkspaceId = thread.workspace_id
      }
    },

    restoreThread(threadId: string, expectedWorkspaceId?: string): boolean {
      if (this.selectedThreadId !== threadId) this.invalidateSnapshotRecovery()
      const thread = this.projection.threadsById[threadId]
      if (!thread) {
        this.selectedThreadId = null
        this.selectionError = '请求的会话不存在或当前账号不可见。'
        return false
      }
      if (expectedWorkspaceId && thread.workspace_id !== expectedWorkspaceId) {
        this.selectedThreadId = null
        this.selectedWorkspaceId = null
        this.workspaceSelectionState = WorkspaceSelectionState.Missing
        this.selectionError = '会话与路由中的项目不匹配。'
        return false
      }
      this.selectedHostId = thread.host_id
      if (!this.restoreWorkspace(thread.workspace_id)) return false
      this.selectedThreadId = threadId
      return true
    },

    async restoreRouteSelection(
      route: CodexTaskRoute,
      scope: 'project' | 'host' = 'project',
    ): Promise<boolean> {
      const generation = ++routeSelectionGeneration
      const stale = () => generation !== routeSelectionGeneration
      this.invalidateSnapshotRecovery()
      this.selectionError = null
      this.workspaceSelectionState = WorkspaceSelectionState.Loading
      await this.loadHosts()
      if (stale()) return false
      let hostId = route.hostId
      if (hostId && !this.projection.hostsById[hostId]) {
        this.selectedHostId = null
        this.selectedWorkspaceId = null
        this.selectedThreadId = null
        this.workspaceSelectionState = WorkspaceSelectionState.Missing
        this.selectionError = '请求的主机不存在或当前账号不可见。'
        return false
      }
      if (!hostId && (route.threadId || route.workspaceId)) {
        this.workspaceSelectionState = WorkspaceSelectionState.Missing
        this.selectionError = '会话链接缺少可验证的主机定位信息。'
        return false
      }
      hostId ??= this.selectedHostId ?? this.hosts[0]?.host_id
      if (!hostId) {
        this.workspaceSelectionState = WorkspaceSelectionState.Missing
        this.selectionError = '当前没有可用主机。'
        return false
      }
      this.prepareHostSelection(hostId)
      if (
        hostId !== this.selectedHostId ||
        (route.workspaceId && route.workspaceId !== this.selectedWorkspaceId)
      )
        this.selectedWorkspaceId = null
      if (
        hostId !== this.selectedHostId ||
        this.selectedThreadId !== route.threadId
      )
        this.selectedThreadId = null
      this.selectedHostId = hostId
      await this.loadWorkspaces()
      if (stale()) return false
      let routeThread: CodexThread | undefined
      if (route.threadId) {
        routeThread = this.projection.threadsById[route.threadId]
        if (!routeThread) {
          // A deep link can point beyond the first list page. Resolve its identity directly.
          const snapshot = await createCodexThreadsClient().read(
            hostId,
            route.threadId,
            undefined,
            false,
          )
          if (stale()) return false
          routeThread = snapshot.thread
          if (
            routeThread.host_id !== hostId ||
            routeThread.upstream_thread_id !== route.threadId
          ) {
            this.selectionError = '会话与请求的电脑不匹配。'
            return false
          }
        }
        this.projection.threadsById[route.threadId] = routeThread
        if (!this.restoreThread(route.threadId, route.workspaceId)) return false
      }
      const workspaceId =
        routeThread?.workspace_id ??
        route.workspaceId ??
        this.selectedWorkspaceId ??
        this.workspaces.find((workspace) => workspace.enabled)?.workspace_id
      if (!workspaceId) {
        this.selectedWorkspaceId = null
        this.workspaceSelectionState = WorkspaceSelectionState.Missing
        this.selectionError = '当前主机没有可用项目。'
        return false
      }
      if (!this.restoreWorkspace(workspaceId)) return false
      const list = this.loadThreads(scope === 'host' ? null : workspaceId)
      if (routeThread) {
        // List pagination must not delay a verified deep link or its history.
        void list.catch((error) => {
          if (!stale()) this.lastError = error as ApiErrorPayload
        })
        return true
      }
      await list
      if (stale()) return false
      return true
    },

    /** A retry can wait for a metadata-only read before it starts its own snapshot. */
    async retrySelectedHistory(): Promise<string | null> {
      const realtime = useCodexRealtimeStore()
      const { selectedHostId, selectedThreadId } = this
      if (
        !selectedHostId ||
        !selectedThreadId ||
        realtime.historyStatus === 'loading'
      )
        return null
      const generation = sessionLoadGeneration
      const controller = new AbortController()
      historyReadControllers.add(controller)
      const isCurrent = () =>
        generation === sessionLoadGeneration &&
        selectedHostId === this.selectedHostId &&
        selectedThreadId === this.selectedThreadId &&
        realtime.historyStatus === 'loading'
      const cancel = () => {
        if (isCurrent()) realtime.historyStatus = 'idle'
      }
      controller.signal.addEventListener('abort', cancel, { once: true })
      realtime.historyStatus = 'loading'
      try {
        await this.loadThreadSnapshot(true, controller.signal)
        if (!controller.signal.aborted && isCurrent())
          realtime.historyStatus = 'ready'
      } catch (error) {
        if (!controller.signal.aborted && isCurrent()) {
          realtime.historyStatus = 'failed'
          return error instanceof Error
            ? error.message
            : '会话历史重新加载失败。'
        }
      } finally {
        controller.signal.removeEventListener('abort', cancel)
        historyReadControllers.delete(controller)
      }
      return null
    },

    async loadThreadSnapshot(
      includeHistory = true,
      signal?: AbortSignal,
    ): Promise<void> {
      if (!this.selectedHostId || !this.selectedThreadId) return
      const hostId = this.selectedHostId
      const threadId = this.selectedThreadId
      const generation = sessionLoadGeneration
      const requestKey = buildSnapshotRecoveryKey(generation, hostId, threadId)
      const flightKey = `${requestKey}:${includeHistory}`
      if (
        snapshotLoadInFlight?.key === flightKey &&
        !snapshotLoadInFlight.signal?.aborted
      ) {
        return snapshotLoadInFlight.promise
      }
      if (snapshotLoadInFlight) {
        await snapshotLoadInFlight.promise.catch(() => undefined)
        if (
          signal?.aborted ||
          generation !== sessionLoadGeneration ||
          this.selectedHostId !== hostId ||
          this.selectedThreadId !== threadId
        )
          return
        return this.loadThreadSnapshot(includeHistory, signal)
      }
      const recoveryGeneration = this.snapshotRecoveryGeneration + 1
      this.snapshotRecoveryGeneration = recoveryGeneration
      this.snapshotRecoveryKey = requestKey
      this.snapshotReplayBuffer = []
      // The realtime controller may synchronously flush its pending frame into
      // this buffer when recovery starts. Initialize the buffer first.
      this.snapshotRecoveryInFlight = true
      const isCurrentRecovery = (): boolean =>
        generation === sessionLoadGeneration &&
        recoveryGeneration === this.snapshotRecoveryGeneration &&
        this.snapshotRecoveryKey === requestKey &&
        this.selectedHostId === hostId &&
        this.selectedThreadId === threadId
      const request = (async (): Promise<void> => {
        try {
          const snapshot = await createCodexThreadsClient().read(
            hostId,
            threadId,
            undefined,
            includeHistory,
            signal,
          )
          if (signal?.aborted)
            throw new DOMException('Recovery cancelled', 'AbortError')
          if (!isCurrentRecovery()) return
          if (
            !includeHistory &&
            snapshot.history_status === 'not_available_yet'
          ) {
            throw new Error('当前任务实时状态暂不可用。')
          }
          const snapshotEvent = validateCodexRealtimeEvent({
            header: {
              kind: 'codex_realtime_event',
              schema_version: CODEX_REALTIME_SCHEMA_VERSION,
              stream_epoch: CODEX_REALTIME_STREAM_EPOCH,
              cursor: null,
              event_id: `snapshot-${threadId}-${Date.now()}`,
              occurred_at: new Date().toISOString(),
              host_id: hostId,
              workspace_id: snapshot.thread.workspace_id,
              thread_id: threadId,
              turn_id: null,
              item_id: null,
              detail_kind: CodexRealtimeEventType.ThreadSnapshot,
            },
            detail: {
              ...snapshot,
              kind: CodexRealtimeEventType.ThreadSnapshot,
              schema_version: CODEX_REALTIME_SCHEMA_VERSION,
            },
          })
          this.snapshotRecoveryInFlight = false
          const replay = this.snapshotReplayBuffer
          this.snapshotReplayBuffer = []
          this.applyRealtimeEvent(snapshotEvent, {
            bypassSnapshotRecovery: true,
          })
          const fullyCoveredTerminalTurnIds =
            getFullyCoveredTerminalTurnIds(snapshot)
          this.applyRealtimeBatch(
            replay.filter(
              (event) =>
                !(
                  event.header.source_epoch === snapshot.source_epoch &&
                  event.header.source_seq != null &&
                  event.header.source_seq <= (snapshot.source_seq ?? -1) &&
                  isReplayForFullyCoveredTerminalTurn(
                    fullyCoveredTerminalTurnIds,
                    event,
                  )
                ),
            ),
            { bypassSnapshotRecovery: true },
          )
        } catch (error) {
          if (isCurrentRecovery()) {
            this.snapshotRecoveryInFlight = false
            const replay = this.snapshotReplayBuffer
            this.snapshotReplayBuffer = []
            this.applyRealtimeBatch(replay, { bypassSnapshotRecovery: true })
          }
          throw error
        } finally {
          if (isCurrentRecovery()) {
            this.snapshotRecoveryInFlight = false
            this.snapshotRecoveryKey = null
            this.snapshotReplayBuffer = []
          }
        }
      })()
      snapshotLoadInFlight = { key: flightKey, promise: request, signal }
      try {
        await request
      } finally {
        if (snapshotLoadInFlight?.promise === request) {
          snapshotLoadInFlight = null
        }
      }
    },

    async loadMoreHistory(): Promise<void> {
      const beforeCursor = this.selectedHistoryCursor
      const hostId = this.selectedHostId
      const threadId = this.selectedThreadId
      if (!beforeCursor || !hostId || !threadId) return
      const requestGeneration = sessionLoadGeneration
      const requestKey = [
        requestGeneration,
        hostId,
        threadId,
        beforeCursor,
      ].join(':')
      if (historyLoadInFlight?.key === requestKey)
        return historyLoadInFlight.promise

      const controller = new AbortController()
      historyReadControllers.add(controller)
      const request = (async (): Promise<void> => {
        const page = await createCodexThreadsClient().readHistory(
          hostId,
          threadId,
          beforeCursor,
          50,
          controller.signal,
        )
        // 选择或 session 在请求期间变化时，旧页不能覆盖新窗口的 cursor。
        if (
          requestGeneration !== sessionLoadGeneration ||
          this.selectedHostId !== hostId ||
          this.selectedThreadId !== threadId ||
          this.selectedHistoryCursor !== beforeCursor
        ) {
          return
        }
        this.projection = prependCodexHistoryPage(
          this.projection,
          threadId,
          page,
        )
      })()
      historyLoadInFlight = { key: requestKey, promise: request }
      try {
        await request
      } finally {
        historyReadControllers.delete(controller)
        if (historyLoadInFlight?.promise === request) historyLoadInFlight = null
      }
    },

    evictTimelineBodies(protectedItemIds: readonly string[]): void {
      if (!this.selectedThreadId) return
      this.projection = evictCodexTimelineBodies(
        this.projection,
        this.selectedThreadId,
        new Set(protectedItemIds),
        useCodexContentStore().totalBytes,
      )
    },

    async reloadTimelineBody(itemId: string): Promise<void> {
      const hostId = this.selectedHostId
      const threadId = this.selectedThreadId
      if (!hostId || !threadId) return
      const itemKey = codexItemKey(this.projection, threadId, itemId)
      const originalItem = this.projection.itemsById[itemKey]
      const generation = sessionLoadGeneration
      const controller = new AbortController()
      historyReadControllers.add(controller)
      try {
        const reloaded = await createCodexThreadsClient().readHistoryItems(
          hostId,
          threadId,
          [itemId],
          controller.signal,
        )
        if (
          this.projection.itemsById[itemKey] !== originalItem ||
          controller.signal.aborted ||
          generation !== sessionLoadGeneration ||
          this.selectedHostId !== hostId ||
          this.selectedThreadId !== threadId
        )
          return
        this.projection = restoreCodexTimelineBodies(
          this.projection,
          reloaded.items,
        )
      } finally {
        historyReadControllers.delete(controller)
      }
    },

    async ensureThreadReady(): Promise<void> {
      if (!this.selectedHostId || !this.selectedThreadId) {
        throw new Error('继续Codex线程前必须选择线程。')
      }
      if (this.resumedThreadIds.includes(this.selectedThreadId)) return
      const hostId = this.selectedHostId
      const threadId = this.selectedThreadId
      const thread = this.selectedThread
      // A just-created thread has no upstream rollout until its first turn.
      // Starting that turn is the materialization step; resume applies only to
      // threads whose official history already exists.
      if (
        thread?.source_kind === 'remote' &&
        !thread.turn_runtime &&
        this.selectedHistoryStatus === CodexThreadHistoryStatus.NotMaterialized
      ) {
        return
      }
      const generation = sessionLoadGeneration
      if (
        !this.selectedHost?.capabilities.items.some(
          (item) => item.code === CodexCapabilityCode.ThreadResume,
        )
      )
        throw new Error('电脑暂不支持恢复此会话。')
      const accepted = await createCodexThreadsClient().resume(
        hostId,
        threadId,
        this.executionOptions,
      )
      await waitForCodexOperation(hostId, accepted)
      if (
        generation !== sessionLoadGeneration ||
        this.selectedHostId !== hostId ||
        this.selectedThreadId !== threadId
      )
        throw new Error('会话已切换，原消息尚未发送。')
      this.resumedThreadIds.push(threadId)
      await this.loadThreadSnapshot()
    },

    async sendMessage(message: string): Promise<CodexOperationAccepted> {
      const thread = this.selectedThread
      if (this.turnWriteBlockReason) throw new Error(this.turnWriteBlockReason)
      if (!thread || !message.trim())
        throw new Error('请先选择会话并输入内容。')
      if (
        this.selectedSubmissionPhase &&
        this.selectedSubmissionPhase !== 'failed'
      )
        throw new Error('上一条消息仍待确认，请先核对状态。')
      const submission: CodexTurnSubmission = {
        clientOperationId: createCodexIdempotencyKey(),
        hostId: thread.host_id,
        threadId: thread.upstream_thread_id,
        workspaceId: thread.workspace_id,
        message: message.trim(),
        execution: { ...this.executionOptions },
        activeTurnId: thread.active_turn_id,
      }
      this.appendOptimisticUserMessage(
        submission.message,
        submission.clientOperationId,
      )
      return this.submitTurnMessage(submission)
    },

    getFailedSubmissionMessage(clientOperationId: string): string | null {
      const item = this.failedTurnByOperationId[clientOperationId]
      if (
        !item ||
        this.optimisticPhaseByOperationId[clientOperationId] !== 'failed' ||
        item.hostId !== this.selectedHostId ||
        item.threadId !== this.selectedThreadId ||
        item.workspaceId !== this.selectedWorkspaceId
      )
        return null
      return item.message
    },

    async retryMessage(
      clientOperationId: string,
    ): Promise<CodexOperationAccepted> {
      if (this.turnWriteBlockReason) throw new Error(this.turnWriteBlockReason)
      if (
        this.selectedSubmissionPhase &&
        this.selectedSubmissionPhase !== 'failed'
      )
        throw new Error('上一条消息仍待确认，请先核对状态。')
      const submission = this.failedTurnByOperationId[clientOperationId]
      if (!submission || !this.getFailedSubmissionMessage(clientOperationId))
        throw new Error('无法重试此消息，请核对原会话状态。')
      if (
        submission.activeTurnId !== this.selectedThread?.active_turn_id ||
        JSON.stringify(submission.execution) !==
          JSON.stringify(this.executionOptions)
      )
        throw new Error('轮次或执行设置已改变，请取回文本并确认后发送。')
      this.markOptimisticUserMessageSending(clientOperationId)
      return this.submitTurnMessage(submission)
    },

    settleSubmission(threadId: string, id: string): void {
      if (this.submittingByThreadId[threadId]?.clientOperationId === id) {
        Reflect.deleteProperty(this.submittingByThreadId, threadId)
        Reflect.deleteProperty(this.pendingTurnByThreadId, threadId)
      }
      Reflect.deleteProperty(this.optimisticPhaseByOperationId, id)
      Reflect.deleteProperty(this.failedTurnByOperationId, id)
      this.confirmationRequiredOperationIds =
        this.confirmationRequiredOperationIds.filter((value) => value !== id)
    },

    failSubmission(submission: CodexTurnSubmission, uncertain: boolean): void {
      const { clientOperationId: id, threadId } = submission
      this.failedTurnByOperationId[id] = submission
      this.optimisticPhaseByOperationId[id] = uncertain
        ? 'unconfirmed'
        : 'failed'
      if (uncertain) {
        if (!this.confirmationRequiredOperationIds.includes(id))
          this.confirmationRequiredOperationIds.push(id)
      } else {
        Reflect.deleteProperty(this.pendingTurnByThreadId, threadId)
        this.confirmationRequiredOperationIds =
          this.confirmationRequiredOperationIds.filter((value) => value !== id)
      }
      this.markOptimisticUserMessageFailed(id)
    },

    async submitTurnMessage(
      submission: CodexTurnSubmission,
    ): Promise<CodexOperationAccepted> {
      const { hostId, threadId, clientOperationId: id } = submission
      const generation = sessionLoadGeneration
      this.submittingByThreadId[threadId] = submission
      this.optimisticPhaseByOperationId[id] = 'sending'
      const current = () =>
        generation === sessionLoadGeneration &&
        this.submittingByThreadId[threadId]?.clientOperationId === id
      let dispatched = false
      try {
        if (!submission.activeTurnId) await this.ensureThreadReady()
        if (
          !current() ||
          this.selectedHostId !== hostId ||
          this.selectedThreadId !== threadId ||
          this.selectedWorkspaceId !== submission.workspaceId ||
          this.selectedThread?.active_turn_id !== submission.activeTurnId ||
          JSON.stringify(this.executionOptions) !==
            JSON.stringify(submission.execution)
        )
          throw new Error('会话或执行设置已改变，消息尚未发送。')
        const reason = this.turnWriteBlockReason
        if (reason) throw new Error(reason)
        const request = {
          client_operation_id: id,
          message: submission.message,
          execution: submission.execution,
        }
        const client = createCodexThreadsClient()
        dispatched = true
        const accepted = submission.activeTurnId
          ? await client.steer(hostId, threadId, request)
          : await client.startTurn(hostId, threadId, request)
        if (!current()) return accepted
        this.pendingTurnByThreadId[threadId] = accepted
        this.optimisticPhaseByOperationId[id] = 'accepted'
        Reflect.deleteProperty(this.failedTurnByOperationId, id)
        return accepted
      } catch (error) {
        // A matching server message can precede either the HTTP reply or a lost connection.
        if (current())
          this.failSubmission(
            submission,
            dispatched && !isDefiniteRejection(error),
          )
        throw error
      }
    },

    async verifyPendingSubmission(): Promise<void> {
      const threadId = this.selectedThreadId
      const hostId = this.selectedHostId
      const pending = this.selectedPendingTurn
      if (!threadId || !hostId || !pending) return
      const submission = this.submittingByThreadId[threadId]
      if (!submission || submission.hostId !== hostId) return
      const operation = await readCodexOperation(hostId, pending)
      if (
        this.pendingTurnByThreadId[threadId]?.operation_id !==
          pending.operation_id ||
        operation.host_id !== hostId ||
        (operation.thread_id && operation.thread_id !== threadId)
      )
        return
      if (operation.status === 'completed') {
        this.updateOptimisticUserMessageStatus(
          submission.clientOperationId,
          CodexTimelineItemStatus.Completed,
        )
        this.settleSubmission(threadId, submission.clientOperationId)
        return
      }
      if (
        ['failed', 'cancelled', 'unknown', 'timed_out'].includes(
          operation.status,
        )
      ) {
        const error = new CodexOperationError(operation)
        this.failSubmission(submission, !error.rejected)
        throw error
      }
    },

    async interruptTurn(): Promise<CodexOperationAccepted> {
      const blockReason = getCodexRealtimeWriteBlockReason(
        useCodexRealtimeStore().status,
        'interrupt',
        this.selectedHost,
      )
      if (blockReason) throw new Error(blockReason)
      if (!this.selectedHostId || !this.selectedThreadId) {
        throw new Error('中断操作前必须选择线程。')
      }
      const accepted = await createCodexThreadsClient().interrupt(
        this.selectedHostId,
        this.selectedThreadId,
      )
      return accepted
    },

    async compactThread(): Promise<CodexOperationAccepted> {
      const blockReason = getCodexRealtimeWriteBlockReason(
        useCodexRealtimeStore().status,
        'compact',
        this.selectedHost,
      )
      if (blockReason) throw new Error(blockReason)
      if (!this.selectedHostId || !this.selectedThreadId) {
        throw new Error('压缩操作前必须选择线程。')
      }
      const accepted = await createCodexThreadsClient().compact(
        this.selectedHostId,
        this.selectedThreadId,
      )
      return accepted
    },

    /**
     * 将当前选择恢复为服务端权威视图；同一选择的并发请求必须复用一次只读同步，
     * 防止 stalled 提示和连接恢复同时读取时交错覆盖快照或扩大 Agent 读取负载。
     */
    async refreshAuthority(signal?: AbortSignal): Promise<void> {
      const generation = sessionLoadGeneration
      const hostId = this.selectedHostId
      const workspaceId = this.selectedWorkspaceId
      const threadId = this.selectedThreadId
      const requestKey = [
        generation,
        hostId ?? '',
        workspaceId ?? '',
        threadId ?? '',
      ].join(':')
      if (
        authorityRefreshInFlight?.key === requestKey &&
        !authorityRefreshInFlight.signal?.aborted
      )
        return authorityRefreshInFlight.promise

      const isCurrentSelection = (): boolean =>
        !signal?.aborted &&
        generation === sessionLoadGeneration &&
        this.selectedHostId === hostId &&
        this.selectedWorkspaceId === workspaceId &&
        this.selectedThreadId === threadId

      const request = (async (): Promise<void> => {
        await this.loadHosts()
        if (!isCurrentSelection()) return
        if (hostId) {
          await Promise.all([
            this.loadWorkspaces(),
            this.loadThreads(this.threadQueryWorkspaceId),
          ])
          if (!isCurrentSelection()) return
        }
        if (!threadId) return
        const needsConfirmation = ['unconfirmed', 'accepted'].includes(
          this.selectedSubmissionPhase ?? '',
        )
        await this.loadThreadSnapshot(needsConfirmation, signal)
      })()
      authorityRefreshInFlight = { key: requestKey, promise: request, signal }
      try {
        await request
      } finally {
        if (authorityRefreshInFlight?.promise === request)
          authorityRefreshInFlight = null
      }
    },

    applyRealtimeEvent(
      event: CodexRealtimeEvent,
      options: { bypassSnapshotRecovery?: boolean } = {},
    ): void {
      this.applyRealtimeBatch([event], options)
    },

    /**
     * 同一个网络批次只提交一次投影，避免流式 delta 逐条触发 Vue 刷新。
     */
    applyRealtimeBatch(
      events: readonly CodexRealtimeEvent[],
      options: { bypassSnapshotRecovery?: boolean } = {},
    ): void {
      events = events.filter(
        (event) =>
          !event.header.thread_id ||
          event.header.host_id === this.selectedHostId,
      )
      const snapshotRecoveryKey =
        this.selectedHostId && this.selectedThreadId
          ? buildSnapshotRecoveryKey(
              sessionLoadGeneration,
              this.selectedHostId,
              this.selectedThreadId,
            )
          : null
      if (
        this.snapshotRecoveryInFlight &&
        this.snapshotRecoveryKey === snapshotRecoveryKey &&
        !options.bypassSnapshotRecovery
      ) {
        this.snapshotReplayBuffer.push(...events)
        return
      }
      let selectionsNeedReconciliation = false
      this.projection = reduceCodexRealtimeBatch(this.projection, events)
      for (const event of events) {
        const detail = event.detail
        if (detail.kind === CodexRealtimeEventType.HostSnapshot)
          selectionsNeedReconciliation = true
        if (
          detail.kind === CodexRealtimeEventType.HostStatusChanged &&
          detail.status !== CodexHostStatus.Online
        )
          this.invalidateResumedThreadsForHost(detail.host_id)
        const items =
          detail.kind === CodexRealtimeEventType.ItemUpsert
            ? [detail.item]
            : detail.kind === CodexRealtimeEventType.ThreadSnapshot
              ? detail.items
              : []
        for (const item of items) {
          const id = item.header.client_operation_id
          if (
            id &&
            item.detail.kind === CodexTimelineItemKind.UserMessage &&
            this.optimisticPhaseByOperationId[id]
          )
            this.settleSubmission(item.header.thread_id, id)
        }
      }
      // Switching hosts clears the rendered timeline, but does not cancel a submitted operation.
      if (
        events.some(
          (event) =>
            event.detail.kind === CodexRealtimeEventType.ThreadSnapshot &&
            event.header.thread_id === this.selectedThreadId,
        ) &&
        this.selectedThreadId
      ) {
        const submission = this.submittingByThreadId[this.selectedThreadId]
        if (submission && submission.hostId === this.selectedHostId) {
          const id = submission.clientOperationId
          const key = codexItemKey(
            this.projection,
            submission.threadId,
            `local-${id}`,
          )
          if (!this.projection.itemsById[key]) {
            this.appendOptimisticUserMessage(submission.message, id)
            if (this.failedTurnByOperationId[id])
              this.markOptimisticUserMessageFailed(id)
          }
        }
      }
      if (selectionsNeedReconciliation) this.reconcileSelections()
    },

    removeHost(hostId: string): void {
      const hosts = this.hosts.filter((host) => host.host_id !== hostId)
      this.projection = replaceCodexHosts(this.projection, hosts)
      this.reconcileSelections()
    },

    reconcileSelections(): void {
      if (
        this.selectedHostId &&
        !this.projection.hostsById[this.selectedHostId]
      ) {
        this.selectedHostId = null
        this.selectedWorkspaceId = null
        this.selectedThreadId = null
        this.pendingTurnByThreadId = {}
        this.submittingByThreadId = {}
        this.pendingThreadStart = null
        this.workspaceSelectionState = WorkspaceSelectionState.Revoked
        this.selectionError = '原主机已撤销或当前账号不可见。'
        return
      }
      if (!this.selectedHostId) {
        this.selectedHostId = this.hosts[0]?.host_id ?? null
      }
      if (!this.selectedHostId) {
        this.selectedWorkspaceId = null
        this.selectedThreadId = null
        return
      }
      const workspace = this.selectedWorkspaceId
        ? this.projection.workspacesById[this.selectedWorkspaceId]
        : null
      if (!workspace || workspace.host_id !== this.selectedHostId) {
        if (this.selectedWorkspaceId) {
          this.workspaceSelectionState = WorkspaceSelectionState.Revoked
          this.selectionError = '原项目已撤销或当前账号不可见。'
        }
        this.selectedWorkspaceId = null
        this.selectedThreadId = null
      }
      const thread = this.selectedThreadId
        ? this.projection.threadsById[this.selectedThreadId]
        : null
      if (!thread || thread.host_id !== this.selectedHostId) {
        this.selectedThreadId = null
      }
    },

    appendOptimisticUserMessage(
      message: string,
      clientOperationId: string,
    ): void {
      if (!this.selectedThreadId) return
      const itemId = `local-${clientOperationId}`
      const item: CodexTextTimelineItem = {
        header: {
          item_id: itemId,
          thread_id: this.selectedThreadId,
          turn_id: this.selectedThread?.active_turn_id ?? null,
          detail_kind: CodexTimelineItemKind.UserMessage,
          schema_version: CODEX_TIMELINE_ITEM_SCHEMA_VERSION,
          status: CodexTimelineItemStatus.Streaming,
          created_at: new Date().toISOString(),
          client_operation_id: clientOperationId,
        },
        detail: {
          kind: CodexTimelineItemKind.UserMessage,
          schema_version: CODEX_TIMELINE_ITEM_SCHEMA_VERSION,
          text: message,
        },
      }
      this.projection = upsertCodexTimelineItem(
        this.projection,
        item,
        CodexTimelineItemSource.Optimistic,
      )
    },

    markOptimisticUserMessageSending(clientOperationId: string): void {
      this.updateOptimisticUserMessageStatus(
        clientOperationId,
        CodexTimelineItemStatus.Streaming,
      )
    },

    markOptimisticUserMessageFailed(clientOperationId: string): void {
      this.updateOptimisticUserMessageStatus(
        clientOperationId,
        CodexTimelineItemStatus.Failed,
      )
    },

    updateOptimisticUserMessageStatus(
      clientOperationId: string,
      status: CodexTimelineItemStatus,
    ): void {
      const itemId = `local-${clientOperationId}`
      const entry = Object.entries(this.projection.itemsById).find(
        ([, value]) =>
          value.header.client_operation_id === clientOperationId &&
          value.header.item_id === itemId,
      )
      const item = entry?.[1]
      if (
        !item ||
        item.detail.kind !== CodexTimelineItemKind.UserMessage ||
        this.projection.itemSourceById[entry?.[0] ?? ''] !==
          CodexTimelineItemSource.Optimistic
      ) {
        return
      }
      // 上方判别式已验证为 user message；显式收窄可保留 header/detail 的联合关联。
      const userMessage = item as CodexTextTimelineItem
      this.projection = replaceCodexTimelineItem(this.projection, {
        ...userMessage,
        header: {
          ...userMessage.header,
          detail_kind: CodexTimelineItemKind.UserMessage,
          status,
        },
      })
    },

    clearSession(): void {
      hostSelection?.controller.abort()
      hostSelection = null
      useCodexContentStore().clear()
      for (const controller of historyReadControllers) controller.abort()
      historyReadControllers.clear()
      sessionLoadGeneration += 1
      routeSelectionGeneration += 1
      this.submittingByThreadId = {}
      this.archivingByThreadId = {}
      this.createdThreadId = null
      this.threadQueryWorkspaceId = null
      hostsLoadInFlight = null
      workspacesLoadInFlight = null
      threadsLoadInFlight = null
      authorityRefreshInFlight = null
      historyLoadInFlight = null
      snapshotLoadInFlight = null
      threadStartInFlight = null
      this.projection = createCodexSessionProjection()
      this.selectedHostId = null
      this.selectedWorkspaceId = null
      this.selectedThreadId = null
      this.threadsLoading = false
      this.pendingTurnByThreadId = {}
      this.failedTurnByOperationId = {}
      this.optimisticPhaseByOperationId = {}
      this.confirmationRequiredOperationIds = []
      this.pendingThreadStart = null
      this.creatingThread = false
      this.creatingThreadScope = null
      this.threadCreateError = null
      this.resumedThreadIds = []
      this.lastError = null
      this.threadSearchTerm = ''
      this.showArchivedThreads = false
      this.threadNextCursor = null
      this.threadLoadRequestId = 0
      this.snapshotRecoveryInFlight = false
      this.snapshotRecoveryKey = null
      this.snapshotReplayBuffer = []
      this.snapshotRecoveryGeneration += 1
    },
  },
})
