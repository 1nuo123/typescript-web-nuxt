import { defineStore } from 'pinia'
import type { CodexTimelineScrollAnchor } from '~/types/codex-timeline-scroll'

export enum CodexContextView {
  Changes = 'changes',
  Output = 'output',
  Approvals = 'approvals',
}

export type CodexCodeWrapPreference = 'auto' | 'wrap' | 'nowrap'

export interface CodexComposerSelectionSnapshot {
  start: number
  end: number
  focused: boolean
}

const CODEX_DRAFT_RETENTION_LIMIT = 24
const CODE_WRAP_STORAGE_KEY = 'codex-ui:code-wrap:v1'
const DIFF_WRAP_STORAGE_KEY = 'codex-ui:diff-wrap:v1'

const readStoredCodeWrap = (): CodexCodeWrapPreference => {
  if (!import.meta.client) return 'auto'
  try {
    const saved = window.localStorage.getItem(CODE_WRAP_STORAGE_KEY)
    if (saved === 'wrap' || saved === 'nowrap' || saved === 'auto') {
      return saved
    }
  } catch {
    return 'auto'
  }
  return 'auto'
}

const readStoredDiffWrap = (): boolean => {
  if (!import.meta.client) return true
  try {
    const saved = window.localStorage.getItem(DIFF_WRAP_STORAGE_KEY)
    if (saved === 'false') return false
    if (saved === 'true') return true
  } catch {
    return true
  }
  return true
}

interface CodexUiStoreState {
  draftsByThreadId: Record<string, string>
  composeDraftsByWorkspaceKey: Record<string, string>
  pendingComposerSelectionByThreadId: Record<
    string,
    CodexComposerSelectionSnapshot
  >
  mobilePanelOpen: boolean
  navigationCollapsed: boolean
  itemDisclosureOpenByThreadId: Record<string, Record<string, boolean>>
  timelineFollowByThreadId: Record<string, boolean>
  timelineScrollTopByThreadId: Record<string, number>
  timelineAnchorByThreadId: Record<string, CodexTimelineScrollAnchor | null>
  threadListScrollTopByRouteKey: Record<string, number>
  contextPanelOpen: boolean
  contextView: CodexContextView
  selectedContextItemId: string | null
  codeWrapPreference: CodexCodeWrapPreference
  diffSoftWrap: boolean
  commandTextExpandedInContext: boolean
}

export const useCodexUiStore = defineStore('codex-ui', {
  state: (): CodexUiStoreState => ({
    draftsByThreadId: {},
    composeDraftsByWorkspaceKey: {},
    pendingComposerSelectionByThreadId: {},
    mobilePanelOpen: false,
    navigationCollapsed: false,
    itemDisclosureOpenByThreadId: {},
    timelineFollowByThreadId: {},
    timelineScrollTopByThreadId: {},
    timelineAnchorByThreadId: {},
    threadListScrollTopByRouteKey: {},
    contextPanelOpen: false,
    contextView: CodexContextView.Changes,
    selectedContextItemId: null,
    codeWrapPreference: readStoredCodeWrap(),
    diffSoftWrap: readStoredDiffWrap(),
    commandTextExpandedInContext: false,
  }),
  actions: {
    itemDisclosureOpen(
      threadId: string,
      itemId: string,
      defaultOpen = false,
    ): boolean {
      return (
        this.itemDisclosureOpenByThreadId[threadId]?.[itemId] ?? defaultOpen
      )
    },
    setItemDisclosureOpen(
      threadId: string,
      itemId: string,
      open: boolean,
    ): void {
      const threadChoices = (this.itemDisclosureOpenByThreadId[threadId] ??= {})
      threadChoices[itemId] = open
    },
    toggleNavigation(): void {
      this.navigationCollapsed = !this.navigationCollapsed
    },
    setCodeWrapPreference(preference: CodexCodeWrapPreference): void {
      this.codeWrapPreference = preference
      if (import.meta.client) {
        try {
          window.localStorage.setItem(CODE_WRAP_STORAGE_KEY, preference)
        } catch {
          // 忽略存储限制
        }
      }
    },
    setDiffSoftWrap(wrap: boolean): void {
      this.diffSoftWrap = wrap
      if (import.meta.client) {
        try {
          window.localStorage.setItem(
            DIFF_WRAP_STORAGE_KEY,
            wrap ? 'true' : 'false',
          )
        } catch {
          // 忽略存储限制
        }
      }
    },
    setCommandTextExpandedInContext(expanded: boolean): void {
      this.commandTextExpandedInContext = expanded
    },
    setDraft(threadId: string, draft: string): void {
      this.draftsByThreadId[threadId] = draft
      const retainedEntries = Object.entries(this.draftsByThreadId).slice(
        -CODEX_DRAFT_RETENTION_LIMIT,
      )
      this.draftsByThreadId = Object.fromEntries(retainedEntries)
    },
    clearDraft(threadId: string): void {
      this.draftsByThreadId = Object.fromEntries(
        Object.entries(this.draftsByThreadId).filter(
          ([candidateThreadId]) => candidateThreadId !== threadId,
        ),
      )
    },
    setComposeDraft(workspaceKey: string, draft: string): void {
      if (!draft) {
        Reflect.deleteProperty(this.composeDraftsByWorkspaceKey, workspaceKey)
        return
      }
      this.composeDraftsByWorkspaceKey[workspaceKey] = draft
    },
    clearComposeDraft(workspaceKey: string): void {
      Reflect.deleteProperty(this.composeDraftsByWorkspaceKey, workspaceKey)
    },
    setPendingComposerSelection(
      threadId: string,
      selection: CodexComposerSelectionSnapshot,
    ): void {
      this.pendingComposerSelectionByThreadId[threadId] = selection
    },
    consumePendingComposerSelection(
      threadId: string,
    ): CodexComposerSelectionSnapshot | null {
      const snapshot = this.pendingComposerSelectionByThreadId[threadId] ?? null
      Reflect.deleteProperty(this.pendingComposerSelectionByThreadId, threadId)
      return snapshot
    },
    setTimelinePosition(
      threadId: string,
      follow: boolean,
      scrollTop: number,
      anchor?: CodexTimelineScrollAnchor | null,
    ): void {
      this.timelineFollowByThreadId[threadId] = follow
      this.timelineScrollTopByThreadId[threadId] = scrollTop
      if (anchor !== undefined) {
        this.timelineAnchorByThreadId[threadId] = anchor
      } else if (follow) {
        this.timelineAnchorByThreadId[threadId] = null
      }
    },
    /** 列表位置仅保留在内存，避免把阅读行为和会话正文写入持久化浏览器存储。 */
    setThreadListScrollPosition(routeKey: string, scrollTop: number): void {
      this.threadListScrollTopByRouteKey[routeKey] = Math.max(0, scrollTop)
    },
    openContext(
      view: CodexContextView,
      selectedItemId: string | null = null,
    ): void {
      this.contextView = view
      this.selectedContextItemId = selectedItemId
      this.contextPanelOpen = true
    },
    selectContext(
      view: CodexContextView,
      selectedItemId: string | null = null,
    ): void {
      this.contextView = view
      this.selectedContextItemId = selectedItemId
    },
    closeContext(): void {
      this.contextPanelOpen = false
      this.selectedContextItemId = null
    },
    clearTransientUi(): void {
      this.mobilePanelOpen = false
      this.contextPanelOpen = false
      this.selectedContextItemId = null
    },
    clearUi(): void {
      const codeWrap = this.codeWrapPreference
      const diffWrap = this.diffSoftWrap
      this.$reset()
      this.codeWrapPreference = codeWrap
      this.diffSoftWrap = diffWrap
    },
  },
})
