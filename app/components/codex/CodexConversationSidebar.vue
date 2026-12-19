<template>
  <aside
    ref="sidebarRoot"
    class="codex-conversations flex min-h-0 min-w-0 flex-1 flex-col border-t border-line"
    aria-label="项目会话列表"
  >
    <header class="grid shrink-0 gap-1 px-3 py-1">
      <form class="relative" @submit.prevent="submitSearch">
        <Search
          class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <input
          id="codex-thread-search"
          v-model="searchDraft"
          type="search"
          class="h-8 w-full rounded-md border border-line bg-canvas pr-14 pl-8 text-xs outline-none placeholder:text-ink-muted focus:border-line-strong"
          placeholder="搜会话标题（当前项目）"
          aria-label="搜会话标题（当前项目）"
          @compositionstart="composingSearch = true"
          @compositionend="composingSearch = false"
          @keydown.enter="onSearchEnter"
          @input="onSearchInput"
        />
        <button
          v-if="searchDraft || sessionStore.threadSearchTerm"
          type="button"
          class="absolute top-1/2 right-7 grid size-6 -translate-y-1/2 place-items-center rounded text-ink-muted hover:bg-surface-muted hover:text-ink"
          title="清除搜索"
          aria-label="清除搜索"
          @click="clearSearch"
        >
          <X class="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="submit"
          class="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded text-ink-muted hover:bg-surface-muted hover:text-ink"
          title="搜索标题"
          aria-label="搜索标题"
        >
          <ArrowRight class="size-3.5" aria-hidden="true" />
        </button>
      </form>
      <p
        v-if="hasUncommittedDraft"
        class="m-0 flex items-center justify-between gap-2 px-1 text-[0.6875rem] text-ink-muted"
      >
        <span class="truncate">
          生效关键词：{{
            sessionStore.threadSearchTerm || '全部'
          }}（草稿未提交）
        </span>
        <button
          type="button"
          class="shrink-0 font-medium text-accent hover:underline"
          @click="submitSearch"
        >
          搜索
        </button>
      </p>

      <div
        class="codex-segmented grid grid-cols-2 rounded-lg p-0.5"
        role="tablist"
        aria-label="会话范围"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="!sessionStore.showArchivedThreads"
          class="h-7 rounded text-xs"
          :class="
            !sessionStore.showArchivedThreads
              ? 'bg-elevated font-semibold text-ink'
              : 'text-ink-muted'
          "
          @click="setArchived(false)"
        >
          未归档
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="sessionStore.showArchivedThreads"
          class="h-7 rounded text-xs"
          :class="
            sessionStore.showArchivedThreads
              ? 'bg-elevated font-semibold text-ink'
              : 'text-ink-muted'
          "
          @click="setArchived(true)"
        >
          已归档
        </button>
      </div>

      <div
        class="flex flex-wrap items-center justify-between gap-1 px-1 text-[0.6875rem] text-ink-muted"
      >
        <span class="truncate">{{ rangeSummary }}</span>
        <span
          v-if="runningCount > 0 && !sessionStore.showArchivedThreads"
          class="shrink-0 font-medium text-accent"
        >
          执行中 {{ runningCount }}
        </span>
      </div>
    </header>

    <div
      ref="threadListContainer"
      class="min-h-0 flex-1 overflow-y-auto px-2 pb-2"
    >
      <AppAlert
        v-if="actionError"
        variant="danger"
        title="操作未完成"
        :description="actionError"
        class="mb-2"
      />
      <AppSkeleton
        v-if="sessionStore.loading || sessionStore.threadsLoading"
        class="h-36"
      />
      <div
        v-else-if="sessionStore.threads.length === 0"
        class="grid justify-items-center gap-2 px-3 py-8 text-center"
      >
        <p class="m-0 text-xs leading-5 text-ink-muted">
          {{ emptyStateMessage }}
        </p>
        <button
          v-if="sessionStore.threadSearchTerm"
          type="button"
          class="min-h-8 rounded-md border border-line bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
          @click="clearSearch"
        >
          清除搜索
        </button>
      </div>
      <div v-else class="grid gap-2">
        <section
          v-for="section in groupedThreadSections"
          :key="section.key"
          class="grid gap-0.5"
        >
          <p
            v-if="section.label"
            class="m-0 px-2 pt-1 pb-0.5 text-[0.6875rem] font-medium text-ink-muted"
          >
            {{ section.label }}
          </p>
          <article
            v-for="entry in section.entries"
            :key="entry.thread.upstream_thread_id"
            :data-codex-thread-id="entry.thread.upstream_thread_id"
            class="group relative grid min-w-0 grid-cols-[minmax(0,1fr)_2rem] rounded-md border-l-2 transition-colors"
            :class="
              entry.thread.upstream_thread_id === sessionStore.selectedThreadId
                ? 'border-accent bg-surface-muted'
                : 'border-transparent hover:bg-surface-muted/65'
            "
          >
            <NuxtLink
              :to="threadRoute(entry.thread)"
              class="grid min-w-0 gap-0.5 rounded-md px-2.5 py-2 no-underline"
              :title="entry.title.full"
              :aria-label="entry.title.full + '，' + entry.status.label"
              :aria-current="
                entry.thread.upstream_thread_id ===
                sessionStore.selectedThreadId
                  ? 'page'
                  : undefined
              "
              @click="handleSelectThread(entry.thread.upstream_thread_id)"
            >
              <span class="flex min-w-0 items-center gap-1.5">
                <Pin
                  v-if="entry.thread.is_pinned"
                  class="size-3 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                <span
                  class="truncate text-[0.875rem] leading-5 font-medium text-ink"
                  >{{ entry.title.summary }}</span
                >
              </span>
              <span
                class="flex min-w-0 items-center gap-1.5 text-xs leading-[1.125rem] text-ink-muted"
              >
                <span
                  class="inline-flex shrink-0 items-center gap-1"
                  :class="statusToneTextClass(entry.status.tone)"
                >
                  <ShieldAlert
                    v-if="entry.status.key === 'awaiting_approval'"
                    class="size-3"
                    aria-hidden="true"
                  />
                  <AlertCircle
                    v-else-if="entry.status.key === 'failed'"
                    class="size-3"
                    aria-hidden="true"
                  />
                  <LoaderCircle
                    v-else-if="entry.status.isRunning"
                    class="size-3 animate-spin"
                    aria-hidden="true"
                  />
                  <span>{{ entry.status.label }}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span class="truncate">{{
                  relativeTime(entry.thread.recency_at)
                }}</span>
              </span>
            </NuxtLink>
            <details
              v-if="canOperate"
              class="relative self-center"
              @toggle="handleMenuToggle"
              @click.stop
            >
              <summary
                class="grid size-8 list-none place-items-center rounded-md text-ink-muted opacity-0 hover:bg-elevated hover:text-ink group-hover:opacity-100 focus-visible:opacity-100"
                :class="
                  entry.thread.upstream_thread_id ===
                  sessionStore.selectedThreadId
                    ? 'opacity-100'
                    : ''
                "
                title="会话菜单"
                aria-label="会话菜单"
              >
                <Ellipsis class="size-4" aria-hidden="true" />
              </summary>
              <div
                class="absolute right-0 z-40 grid w-38 rounded-md border border-line bg-elevated p-1 text-xs shadow-pop"
                :class="menuAbove ? 'bottom-8 top-auto' : 'top-8'"
              >
                <button
                  type="button"
                  class="flex min-h-9 items-center gap-2 rounded px-2 text-left hover:bg-surface-muted"
                  @click="beginRename($event, entry.thread)"
                >
                  <Pencil class="size-3.5" aria-hidden="true" />重命名
                </button>
                <button
                  type="button"
                  class="flex min-h-9 items-center gap-2 rounded px-2 text-left hover:bg-surface-muted disabled:opacity-50"
                  :disabled="!!busyThreadId || isArchiving(entry.thread)"
                  @click="
                    runThreadAction($event, entry.thread, () =>
                      toggleThreadPin(entry.thread),
                    )
                  "
                >
                  <PinOff
                    v-if="entry.thread.is_pinned"
                    class="size-3.5"
                    aria-hidden="true"
                  />
                  <Pin v-else class="size-3.5" aria-hidden="true" />
                  {{ entry.thread.is_pinned ? '取消置顶' : '置顶' }}
                </button>
                <div class="my-1 border-t border-line" role="separator" />
                <button
                  type="button"
                  class="flex min-h-9 items-center gap-2 rounded px-2 text-left hover:bg-surface-muted disabled:opacity-50"
                  :disabled="
                    !!busyThreadId ||
                    isArchiving(entry.thread) ||
                    Boolean(sessionStore.archiveBlockReasonFor(entry.thread))
                  "
                  :title="
                    sessionStore.archiveBlockReasonFor(entry.thread) ||
                    undefined
                  "
                  @click="
                    runThreadAction($event, entry.thread, () =>
                      toggleArchive(entry.thread),
                    )
                  "
                >
                  <LoaderCircle
                    v-if="isArchiving(entry.thread)"
                    class="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <ArchiveRestore
                    v-else-if="entry.thread.archived"
                    class="size-3.5"
                    aria-hidden="true"
                  />
                  <Archive v-else class="size-3.5" aria-hidden="true" />
                  {{
                    isArchiving(entry.thread)
                      ? entry.thread.archived
                        ? '恢复中…'
                        : '归档中…'
                      : entry.thread.archived
                        ? '恢复'
                        : '归档'
                  }}
                </button>
              </div>
            </details>
          </article>
        </section>
      </div>
      <CodexThreadLoadMore />
    </div>

    <CodexConversationRenameDialog
      :open="renamingThread !== null"
      :thread="renamingThread"
      @close="closeRename"
    />
  </aside>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowRight,
  Ellipsis,
  LoaderCircle,
  Pencil,
  Pin,
  PinOff,
  Search,
  ShieldAlert,
  X,
} from '@lucide/vue'
import type { CodexThread } from '~/types/codex-thread'
import { AuthScope } from '~/types/auth'
import { buildCodexTaskRoute } from '~/types/routes'
import { useCodexThreadListScrollAnchor } from '~/composables/useCodexThreadListScrollAnchor'
import {
  formatCodexThreadRangeSummary,
  formatCodexThreadTitle,
  codexStatusToneClass as statusToneTextClass,
  formatCodexRelativeTime as relativeTime,
  resolveCodexThreadStatus,
} from '~/utils/codex-presentation'

const emit = defineEmits<{
  'select-thread': [threadId: string]
}>()

const authStore = useAuthStore()
const canOperate = computed(() => authStore.canScope(AuthScope.CodexOperate))
const {
  searchDraft,
  composingSearch,
  hasUncommittedDraft,
  onSearchEnter,
  submitSearch,
  clearSearch,
  setArchived,
  onSearchInput,
} = useCodexThreadSearch()
const sessionStore = useCodexSessionStore()
const approvalsStore = useCodexApprovalsStore()
const uiStore = useCodexUiStore()
const sidebarRoot = ref<HTMLElement | null>(null)
const isArchiving = (thread: CodexThread) =>
  Boolean(sessionStore.archivingByThreadId[thread.upstream_thread_id])
const busyThreadId = ref<string | null>(null)
const actionError = ref('')
const renamingThread = ref<CodexThread | null>(null)
const threadListContainer = ref<HTMLElement | null>(null)
const threadListAnchor = useCodexThreadListScrollAnchor(threadListContainer)

const runningCount = computed(
  () => decoratedThreads.value.filter((entry) => entry.status.isRunning).length,
)
const rangeSummary = computed(() =>
  formatCodexThreadRangeSummary({
    archived: sessionStore.showArchivedThreads,
    searchTerm: sessionStore.threadSearchTerm,
    count: sessionStore.threads.length,
    hasMore: Boolean(sessionStore.threadNextCursor),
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

const groupedThreadSections = computed(() => {
  const pinned = decoratedThreads.value.filter(
    (entry) => entry.thread.is_pinned,
  )
  const attention = decoratedThreads.value.filter(
    (entry) => !entry.thread.is_pinned && entry.status.needsAttention,
  )
  const regular = decoratedThreads.value.filter(
    (entry) => !entry.thread.is_pinned && !entry.status.needsAttention,
  )
  const hasMultipleGroups =
    [pinned.length > 0, attention.length > 0, regular.length > 0].filter(
      Boolean,
    ).length > 1

  const sections: {
    key: string
    label: string
    entries: typeof decoratedThreads.value
  }[] = []
  if (pinned.length) {
    sections.push({
      key: 'pinned',
      label: hasMultipleGroups ? '置顶' : '',
      entries: pinned,
    })
  }
  if (attention.length) {
    sections.push({
      key: 'attention',
      label: '需要处理',
      entries: attention,
    })
  }
  if (regular.length) {
    sections.push({
      key: 'recent',
      label: hasMultipleGroups ? '最近' : '',
      entries: regular,
    })
  }
  return sections
})

const closeAllMenus = (except?: HTMLDetailsElement | null) => {
  const menus = sidebarRoot.value?.querySelectorAll('details[open]') ?? []
  menus.forEach((menu) => {
    if (menu !== except) {
      ;(menu as HTMLDetailsElement).open = false
    }
  })
}

const menuAbove = ref(false)
const handleMenuToggle = (event: Event) => {
  const target = event.currentTarget as HTMLDetailsElement | null
  if (target?.open) {
    closeAllMenus(target)
    const bounds = target.getBoundingClientRect()
    const list = threadListContainer.value?.getBoundingClientRect()
    if (list)
      menuAbove.value =
        list.bottom - bounds.bottom < 152 &&
        bounds.top - list.top > list.bottom - bounds.bottom
  }
}

const runThreadAction = async (
  event: Event,
  thread: CodexThread,
  action: () => Promise<void>,
) => {
  if (busyThreadId.value) return
  busyThreadId.value = thread.upstream_thread_id
  actionError.value = ''
  const menu = (event.target as HTMLElement).closest('details')
  menu?.querySelector('summary')?.focus()
  try {
    await action()
  } catch (error) {
    actionError.value =
      error instanceof Error ? error.message : '请重新核对操作状态。'
  } finally {
    if (menu) menu.open = false
    busyThreadId.value = null
  }
}

const emptyStateMessage = computed(() => {
  const scope = sessionStore.showArchivedThreads ? '已归档' : '未归档'
  if (sessionStore.threadSearchTerm) {
    return `在${scope}中匹配「${sessionStore.threadSearchTerm}」0 条。`
  }
  if (sessionStore.showArchivedThreads) {
    return '当前项目没有已归档会话。'
  }
  return '当前项目还没有会话。'
})

const taskRouteFilters = () => ({
  searchTerm: sessionStore.threadSearchTerm || undefined,
  archived: sessionStore.showArchivedThreads,
})

const threadListRouteKey = computed(() =>
  JSON.stringify({
    hostId: sessionStore.selectedHostId,
    workspaceId: sessionStore.selectedWorkspaceId,
    searchTerm: sessionStore.threadSearchTerm,
    archived: sessionStore.showArchivedThreads,
  }),
)

watch(
  () =>
    sessionStore.threads.map((thread) =>
      [
        thread.upstream_thread_id,
        thread.recency_at,
        thread.status,
        thread.turn_runtime?.phase ?? '',
        thread.turn_runtime?.lease_generation ?? '',
      ].join(':'),
    ),
  () => {
    threadListAnchor.capture()
    threadListAnchor.restore()
  },
  { flush: 'sync' },
)

const threadRoute = (thread: CodexThread): string =>
  buildCodexTaskRoute(thread.upstream_thread_id, {
    hostId: thread.host_id,
    workspaceId: thread.workspace_id,
    ...taskRouteFilters(),
  })

const handleSelectThread = (threadId: string): void => {
  sessionStore.selectThread(threadId)
  emit('select-thread', threadId)
}

const beginRename = (event: Event, thread: CodexThread): void => {
  const menu = (event.target as HTMLElement).closest('details')
  menu?.querySelector('summary')?.focus()
  if (menu) menu.open = false
  renamingThread.value = thread
}

const closeRename = (): void => {
  renamingThread.value = null
}

const toggleThreadPin = async (thread: CodexThread): Promise<void> => {
  await sessionStore.updateThreadPin(thread, !thread.is_pinned)
}

const toggleArchive = async (thread: CodexThread): Promise<void> => {
  if (thread.archived) await sessionStore.unarchiveThread(thread)
  else await sessionStore.archiveThread(thread)
}

const handleDocumentPointerDown = (event: PointerEvent) => {
  const target = event.target as HTMLElement | null
  const activeMenu = target?.closest('details')
  closeAllMenus(activeMenu as HTMLDetailsElement | null)
}

const handleGlobalKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  const menu = sidebarRoot.value?.querySelector('details[open]')
  if (menu) {
    event.preventDefault()
    menu.querySelector('summary')?.focus()
    closeAllMenus()
  }
}

watch(
  [threadListRouteKey, () => sessionStore.threadsLoading],
  ([key, loading], [oldKey, wasLoading]) => {
    const el = threadListContainer.value
    if (!el) return
    if (!wasLoading) uiStore.setThreadListScrollPosition(oldKey, el.scrollTop)
    if (!loading)
      void nextTick(() => {
        if (threadListRouteKey.value === key)
          el.scrollTop = uiStore.threadListScrollTopByRouteKey[key] ?? 0
      })
  },
)
onBeforeUnmount(closeRename)

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  window.addEventListener('keydown', handleGlobalKeydown)
  void nextTick(() => {
    const container = threadListContainer.value
    if (!container) return
    container.scrollTop =
      uiStore.threadListScrollTopByRouteKey[threadListRouteKey.value] ?? 0
  })
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  window.removeEventListener('keydown', handleGlobalKeydown)
  if (!sessionStore.threadsLoading && threadListContainer.value) {
    uiStore.setThreadListScrollPosition(
      threadListRouteKey.value,
      threadListContainer.value.scrollTop,
    )
  }
})
</script>
