<template>
  <section
    class="codex-mobile-navigator grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] bg-surface"
  >
    <!-- F04: 压缩顶栏高度（默认首条会话起点 <= 180 px），主机与连接状态只显示一次 -->
    <header
      class="grid gap-2 border-b border-line px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2"
    >
      <div class="flex min-w-0 items-center gap-1.5">
        <label class="relative min-w-0 flex-1">
          <span class="sr-only">选择电脑</span>
          <span
            class="pointer-events-none absolute top-1/2 left-2.5 size-2 -translate-y-1/2 rounded-full"
            :class="hostStatusDotClass"
            aria-hidden="true"
          />
          <select
            :value="sessionStore.selectedHostId || ''"
            class="h-10 w-full min-w-0 appearance-none rounded-lg border border-line bg-surface-muted pr-7 pl-6.5 text-xs font-medium text-ink"
            aria-label="选择电脑"
            @change="selectHost"
          >
            <option value="" disabled>选择电脑</option>
            <option
              v-for="host in sessionStore.hosts"
              :key="host.host_id"
              :value="host.host_id"
            >
              {{ host.display_name }} ·
              {{ formatCodexHostStatusLabel(host.status, host.connected) }}
            </option>
          </select>
          <ChevronDown
            class="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
        </label>

        <button
          type="button"
          class="relative grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
          :class="
            searchExpanded || sessionStore.threadSearchTerm
              ? 'bg-surface-muted text-ink'
              : ''
          "
          :aria-expanded="searchExpanded"
          title="搜索会话标题"
          aria-label="搜索会话标题"
          @click="toggleSearch"
        >
          <Search class="size-4.5" aria-hidden="true" />
          <span
            v-if="sessionStore.threadSearchTerm && !searchExpanded"
            class="absolute top-2 right-2 size-2 rounded-full bg-accent"
            aria-hidden="true"
          />
        </button>

        <NuxtLink
          v-if="authStore.canScope(AuthScope.CodexApprove)"
          :to="CODEX_APPROVALS_ROUTE"
          class="relative grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
          title="审批中心"
          aria-label="审批中心"
        >
          <ShieldAlert class="size-4.5" aria-hidden="true" />
          <span
            v-if="approvalsStore.pending.length"
            class="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-warning px-1 text-[0.5625rem] font-bold leading-4 text-white"
          >
            {{ approvalsStore.pending.length }}
          </span>
        </NuxtLink>

        <details ref="moreMenuRef" class="relative shrink-0">
          <summary
            class="grid size-11 list-none place-items-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
            title="更多导航与设置"
            aria-label="更多导航与设置"
          >
            <Ellipsis class="size-4.5" aria-hidden="true" />
          </summary>
          <div
            class="absolute top-12 right-0 z-40 grid w-44 rounded-lg border border-line bg-elevated p-1.5 text-xs shadow-pop"
          >
            <NuxtLink
              :to="CODEX_PROJECTS_ROUTE"
              class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-ink no-underline hover:bg-surface-muted"
              @click="closeMoreMenu"
            >
              <FolderGit2 class="size-4 text-ink-muted" aria-hidden="true" />
              项目管理
            </NuxtLink>
            <NuxtLink
              v-if="authStore.canScope(AuthScope.CodexHostManage)"
              :to="CODEX_SETTINGS_ROUTE"
              class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-ink no-underline hover:bg-surface-muted"
              @click="closeMoreMenu"
            >
              <Settings2 class="size-4 text-ink-muted" aria-hidden="true" />
              电脑与通知设置
            </NuxtLink>
            <div class="my-1 border-t border-line" role="separator" />
            <NuxtLink
              :to="PUBLIC_HOME_ROUTE"
              class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
              @click="closeMoreMenu"
            >
              <Home class="size-4" aria-hidden="true" />
              返回首页工作台
            </NuxtLink>
          </div>
        </details>
      </div>

      <AppAlert
        v-if="hostSelectionError"
        variant="danger"
        title="列表加载失败"
        :description="hostSelectionError"
      />
      <button
        v-if="hostSelectionError"
        type="button"
        class="min-h-11 text-sm"
        @click="loadMobileList"
      >
        重试
      </button>

      <!-- F04 & F06: 范围切换始终可见，搜索按需展开不遮挡范围和首个结果 -->
      <div class="flex min-w-0 items-center justify-between gap-2">
        <div
          class="codex-segmented grid shrink-0 grid-cols-2 rounded-lg p-0.5"
          role="tablist"
          aria-label="会话范围"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="!sessionStore.showArchivedThreads"
            class="min-h-11 rounded-md px-3 text-xs"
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
            class="min-h-11 rounded-md px-3 text-xs"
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

        <span class="min-w-0 truncate text-xs text-ink-muted">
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

      <div v-if="searchExpanded" class="grid gap-1">
        <form class="relative" @submit.prevent="submitSearch">
          <Search
            class="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            ref="searchInputRef"
            v-model="searchDraft"
            type="search"
            class="h-11 w-full rounded-lg border border-line bg-canvas pr-24 pl-9 text-sm outline-none focus:border-line-strong"
            placeholder="搜会话标题（当前主机）"
            aria-label="搜会话标题（当前主机）"
            @compositionstart="composingSearch = true"
            @compositionend="composingSearch = false"
            @keydown.enter="onSearchEnter"
            @input="onSearchInput"
          />
          <button
            v-if="searchDraft || sessionStore.threadSearchTerm"
            type="button"
            class="absolute top-1/2 right-11 grid size-11 -translate-y-1/2 place-items-center rounded-md text-ink-muted hover:text-ink"
            aria-label="清除搜索"
            title="清除搜索"
            @click="clearSearch"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
          <button
            type="submit"
            class="absolute top-1/2 right-0 grid size-11 -translate-y-1/2 place-items-center rounded-md text-ink-muted hover:text-ink"
            aria-label="搜索"
            title="搜索"
          >
            <ArrowRight class="size-4" aria-hidden="true" />
          </button>
        </form>
        <p
          v-if="hasUncommittedDraft"
          class="m-0 flex items-center justify-between gap-2 px-1 text-xs text-ink-muted"
        >
          <span class="truncate">
            生效关键词：{{
              sessionStore.threadSearchTerm || '全部'
            }}（草稿未提交）
          </span>
          <button
            type="button"
            class="shrink-0 font-medium text-accent"
            @click="submitSearch"
          >
            提交搜索
          </button>
        </p>
      </div>
    </header>

    <div ref="listScrollRef" class="min-h-0 overflow-y-auto px-3 py-2">
      <AppSkeleton
        v-if="
          loadingMobileList ||
          sessionStore.loading ||
          sessionStore.threadsLoading
        "
        class="h-44"
      />
      <AppAlert
        v-else-if="sessionStore.lastError"
        variant="danger"
        title="Remote 加载失败"
        :description="sessionStore.lastError.message"
      />
      <div v-else class="grid gap-3">
        <section
          v-for="group in projectGroups"
          :key="group.workspace.workspace_id"
          class="grid gap-0.5"
        >
          <!-- F04: 明确选中标记与折叠展开箭头，不再用误导跳转的右箭头 -->
          <div class="flex min-h-9 min-w-0 items-center gap-1">
            <button
              type="button"
              class="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left hover:bg-surface-muted"
              :aria-pressed="
                group.workspace.workspace_id ===
                sessionStore.selectedWorkspaceId
              "
              @click="selectWorkspace(group.workspace.workspace_id)"
            >
              <Check
                v-if="
                  group.workspace.workspace_id ===
                  sessionStore.selectedWorkspaceId
                "
                class="size-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <Folder
                v-else
                class="size-3.5 shrink-0 text-ink-muted"
                aria-hidden="true"
              />
              <strong
                class="min-w-0 flex-1 truncate text-xs font-semibold"
                :class="
                  group.workspace.workspace_id ===
                  sessionStore.selectedWorkspaceId
                    ? 'text-ink'
                    : 'text-ink-muted'
                "
              >
                {{ group.workspace.display_name }}
              </strong>
              <span
                v-if="
                  group.workspace.workspace_id ===
                  sessionStore.selectedWorkspaceId
                "
                class="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[0.625rem] font-medium text-accent"
              >
                新建目标
              </span>
              <Pin
                v-if="group.workspace.is_pinned"
                class="size-3 shrink-0 text-ink-muted"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              class="grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink"
              :aria-expanded="
                !collapsedWorkspaces[group.workspace.workspace_id]
              "
              :aria-label="
                collapsedWorkspaces[group.workspace.workspace_id]
                  ? `展开 ${group.workspace.display_name}`
                  : `折叠 ${group.workspace.display_name}`
              "
              @click="toggleWorkspaceCollapse(group.workspace.workspace_id)"
            >
              <ChevronDown
                class="size-4 transition-transform"
                :class="
                  collapsedWorkspaces[group.workspace.workspace_id]
                    ? '-rotate-90'
                    : ''
                "
                aria-hidden="true"
              />
            </button>
          </div>

          <div
            v-if="!collapsedWorkspaces[group.workspace.workspace_id]"
            class="grid divide-y divide-line/60"
          >
            <NuxtLink
              v-for="entry in group.entries"
              :key="entry.thread.upstream_thread_id"
              :to="threadRoute(entry.thread)"
              class="grid min-h-13 min-w-0 gap-0.5 rounded-lg border-l-2 px-3 py-2.5 no-underline transition-colors"
              :class="
                entry.thread.upstream_thread_id ===
                sessionStore.selectedThreadId
                  ? 'border-accent bg-surface-muted'
                  : 'border-transparent bg-transparent hover:bg-surface-muted/65'
              "
              :title="entry.title.full"
              :aria-label="entry.title.full + '，' + entry.status.label"
              :data-codex-thread-id="entry.thread.upstream_thread_id"
              :aria-current="
                entry.thread.upstream_thread_id ===
                sessionStore.selectedThreadId
                  ? 'page'
                  : undefined
              "
              @click="
                sessionStore.selectThread(entry.thread.upstream_thread_id)
              "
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
                  :class="statusToneClass(entry.status.tone)"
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

            <div
              v-if="group.entries.length === 0"
              class="flex items-center justify-between gap-2 px-3 py-2.5 text-xs text-ink-muted"
            >
              <span>{{ emptyGroupMessage }}</span>
              <button
                v-if="sessionStore.threadSearchTerm"
                type="button"
                class="shrink-0 font-medium text-accent"
                @click="clearSearch"
              >
                清除搜索
              </button>
            </div>
          </div>
        </section>

        <p
          v-if="projectGroups.length === 0"
          class="m-0 py-10 text-center text-sm text-ink-muted"
        >
          当前电脑没有可用项目。
        </p>
        <CodexThreadLoadMore :workspace-id="null" />
      </div>
    </div>

    <!-- F04: 拇指易触达的底部新建入口，明确标出目标项目 -->
    <footer
      class="border-t border-line bg-surface px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <button
        type="button"
        class="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-canvas hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="!canCreate || sessionStore.creatingThread"
        :aria-busy="sessionStore.creatingThread"
        @click="createConversation"
      >
        <LoaderCircle
          v-if="sessionStore.creatingThread"
          class="size-4 animate-spin"
          aria-hidden="true"
        />
        <SquarePen v-else class="size-4" aria-hidden="true" />
        <span class="truncate">
          {{ newTaskButtonLabel }}
        </span>
      </button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Ellipsis,
  Folder,
  FolderGit2,
  Home,
  LoaderCircle,
  Pin,
  Search,
  Settings2,
  ShieldAlert,
  SquarePen,
  X,
} from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import { CodexHostStatus } from '~/types/codex-host'
import type { CodexThread } from '~/types/codex-thread'
import type { CodexWorkspace } from '~/types/codex-workspace'
import {
  CODEX_APPROVALS_ROUTE,
  CODEX_PROJECTS_ROUTE,
  CODEX_SETTINGS_ROUTE,
  PUBLIC_HOME_ROUTE,
  buildCodexTaskRoute,
  buildCodexTasksRoute,
} from '~/types/routes'
import {
  formatCodexHostStatusLabel,
  formatCodexThreadRangeSummary,
  formatCodexThreadTitle,
  codexStatusToneClass as statusToneClass,
  formatCodexRelativeTime as relativeTime,
  resolveCodexThreadStatus,
} from '~/utils/codex-presentation'

interface CodexMobileProjectGroup {
  workspace: CodexWorkspace
  entries: {
    thread: CodexThread
    title: ReturnType<typeof formatCodexThreadTitle>
    status: ReturnType<typeof resolveCodexThreadStatus>
  }[]
}

const sessionStore = useCodexSessionStore()
const approvalsStore = useCodexApprovalsStore()
const uiStore = useCodexUiStore()
const authStore = useAuthStore()
const route = useRoute()

const { canCreate, taskRouteFilters, createConversation } =
  useCodexTaskNavigation()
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
const searchExpanded = ref(Boolean(sessionStore.threadSearchTerm))
const searchInputRef = ref<HTMLInputElement | null>(null)
const moreMenuRef = ref<HTMLDetailsElement | null>(null)
const listScrollRef = ref<HTMLElement | null>(null)
const collapsedWorkspaces = reactive<Record<string, boolean>>({})

const hostStatusDotClass = computed(() => {
  const status = sessionStore.selectedHost?.status
  if (status === CodexHostStatus.Online) return 'bg-success'
  if (status === CodexHostStatus.Incompatible) return 'bg-warning'
  return 'bg-ink-muted'
})

const routeScrollKey = computed(() =>
  JSON.stringify({
    mobile: true,
    hostId: sessionStore.selectedHostId,
    searchTerm: sessionStore.threadSearchTerm,
    archived: sessionStore.showArchivedThreads,
  }),
)

/** 移动端导航器直接承载任务列表，因此也必须先按 URL 恢复筛选。 */
const applyRouteFilters = async (reload: boolean): Promise<void> => {
  const routeSearch =
    typeof route.query.search === 'string' ? route.query.search.trim() : ''
  const archived = route.query.archived === 'true'
  if (routeSearch) searchExpanded.value = true
  await sessionStore.applyRouteFilters({
    searchTerm: routeSearch,
    showArchived: archived,
    workspaceId: null,
    reload,
  })
}

watch(
  [
    () => route.query.search,
    () => route.query.archived,
    () => route.query.hostId,
    () => route.query.workspaceId,
  ],
  () => {
    if (route.query.compose || route.params.threadId) return
    if (listScrollRef.value)
      uiStore.setThreadListScrollPosition(
        routeScrollKey.value,
        listScrollRef.value.scrollTop,
      )
    const sameHost =
      sessionStore.threadQueryWorkspaceId === null &&
      (!route.query.hostId ||
        route.query.hostId === sessionStore.selectedHostId)
    const sameWorkspace =
      !route.query.workspaceId ||
      route.query.workspaceId === sessionStore.selectedWorkspaceId
    if (
      sameHost &&
      sameWorkspace &&
      sessionStore.selectedHost &&
      !loadingMobileList.value
    ) {
      void changeMobileRange()
    } else void loadMobileList()
  },
)

// F01: 严格使用共享筛选后的 filteredHostThreads（主机+归档+标题一致），按项目分组
const projectGroups = computed(() => {
  const groups: CodexMobileProjectGroup[] = sessionStore.workspaces
    .filter((w) => w.enabled)
    .map((workspace) => ({ workspace, entries: [] }))
  const byId = new Map(
    groups.map((group) => [group.workspace.workspace_id, group]),
  )
  for (const thread of sessionStore.filteredHostThreads) {
    const group = byId.get(thread.workspace_id)
    if (!group) continue
    group.entries.push({
      thread,
      title: formatCodexThreadTitle(thread),
      status: resolveCodexThreadStatus(
        thread,
        approvalsStore.pendingForThread(thread.upstream_thread_id).length,
      ),
    })
  }
  return groups
})
const visibleEntries = computed(() =>
  projectGroups.value.flatMap((group) => group.entries),
)
const runningCount = computed(
  () => visibleEntries.value.filter((entry) => entry.status.isRunning).length,
)

const rangeSummary = computed(() =>
  formatCodexThreadRangeSummary({
    archived: sessionStore.showArchivedThreads,
    searchTerm: sessionStore.threadSearchTerm,
    count: visibleEntries.value.length,
    hasMore: Boolean(sessionStore.threadNextCursor),
  }),
)

const emptyGroupMessage = computed(() => {
  const scope = sessionStore.showArchivedThreads ? '已归档' : '未归档'
  if (sessionStore.threadSearchTerm) {
    return `在${scope}中匹配 0 条`
  }
  return sessionStore.showArchivedThreads ? '暂无已归档会话' : '暂无未归档会话'
})

const newTaskButtonLabel = computed(() => {
  const projectName = sessionStore.selectedWorkspace?.display_name
  if (!sessionStore.creatingThread && sessionStore.createThreadBlockReason)
    return sessionStore.createThreadBlockReason
  if (sessionStore.creatingThread) {
    return projectName ? `正在「${projectName}」准备新会话…` : '正在准备新会话…'
  }
  return projectName ? `在「${projectName}」新建会话` : '新建会话'
})

const threadRoute = (thread: CodexThread): string =>
  buildCodexTaskRoute(thread.upstream_thread_id, {
    hostId: thread.host_id,
    workspaceId: thread.workspace_id,
    ...taskRouteFilters(),
  })

const hostSelectionError = ref('')

const closeMoreMenu = (): void => {
  if (moreMenuRef.value) moreMenuRef.value.open = false
}

const toggleSearch = async (): Promise<void> => {
  searchExpanded.value = !searchExpanded.value
  if (searchExpanded.value) {
    await nextTick()
    searchInputRef.value?.focus()
  }
}

const toggleWorkspaceCollapse = (workspaceId: string): void => {
  collapsedWorkspaces[workspaceId] = !collapsedWorkspaces[workspaceId]
}

const selectHost = async (event: Event): Promise<void> => {
  hostSelectionError.value = ''
  const hostId = (event.target as HTMLSelectElement).value
  if (!hostId) return
  try {
    await sessionStore.selectHost(hostId)
  } catch {
    hostSelectionError.value =
      sessionStore.selectionError || '电脑切换失败，请重试。'
    return
  }
  if (sessionStore.selectedHostId !== hostId) return
  await navigateTo(
    buildCodexTasksRoute({
      hostId,
      workspaceId: sessionStore.selectedWorkspaceId ?? undefined,
      ...taskRouteFilters(),
    }),
  )
}

const selectWorkspace = (workspaceId: string): void => {
  sessionStore.selectWorkspace(workspaceId)
  void navigateTo(
    buildCodexTasksRoute({
      hostId: sessionStore.selectedHostId ?? undefined,
      workspaceId,
      ...taskRouteFilters(),
    }),
    { replace: true },
  )
}

const handleDocumentPointerDown = (event: PointerEvent): void => {
  if (!moreMenuRef.value?.open) return
  if (moreMenuRef.value.contains(event.target as Node)) return
  closeMoreMenu()
}

const handleGlobalKeydown = (event: KeyboardEvent): void => {
  if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === 'k' &&
    !event.defaultPrevented
  ) {
    event.preventDefault()
    closeMoreMenu()
    searchExpanded.value = true
    void nextTick(() => {
      searchInputRef.value?.focus()
      searchInputRef.value?.select()
    })
  }
  if (event.key === 'Escape' && moreMenuRef.value?.open) {
    moreMenuRef.value.querySelector('summary')?.focus()
    closeMoreMenu()
  }
}

onMounted(async () => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  window.addEventListener('keydown', handleGlobalKeydown)
  await loadMobileList()
})

const loadingMobileList = ref(false)
let loadGeneration = 0
const changeMobileRange = async () => {
  const generation = ++loadGeneration
  hostSelectionError.value = ''
  try {
    await applyRouteFilters(true)
    if (generation === loadGeneration) loadingMobileList.value = false
    await nextTick()
    if (generation === loadGeneration && listScrollRef.value)
      listScrollRef.value.scrollTop =
        uiStore.threadListScrollTopByRouteKey[routeScrollKey.value] ?? 0
  } catch (error) {
    if (generation === loadGeneration)
      hostSelectionError.value =
        error instanceof Error ? error.message : '会话查询失败，请重试。'
  }
}
const loadMobileList = async () => {
  const generation = ++loadGeneration
  hostSelectionError.value = ''
  loadingMobileList.value = true
  try {
    await applyRouteFilters(false)
    if (generation !== loadGeneration) return
    const restored = await sessionStore.restoreRouteSelection(
      {
        hostId:
          typeof route.query.hostId === 'string'
            ? route.query.hostId
            : undefined,
        workspaceId:
          typeof route.query.workspaceId === 'string'
            ? route.query.workspaceId
            : undefined,
      },
      'host',
    )
    if (generation !== loadGeneration) return
    if (!restored && route.query.workspaceId)
      throw new Error(sessionStore.selectionError || '项目暂不可用。')
    if (generation === loadGeneration) loadingMobileList.value = false
    await nextTick()
    if (generation === loadGeneration && listScrollRef.value)
      listScrollRef.value.scrollTop =
        uiStore.threadListScrollTopByRouteKey[routeScrollKey.value] ?? 0
  } catch (error) {
    if (generation === loadGeneration)
      hostSelectionError.value =
        error instanceof Error ? error.message : '会话列表加载失败，请重试。'
  } finally {
    if (generation === loadGeneration) loadingMobileList.value = false
  }
}
onBeforeUnmount(() => {
  loadGeneration++
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  window.removeEventListener('keydown', handleGlobalKeydown)
  if (
    listScrollRef.value &&
    !loadingMobileList.value &&
    !sessionStore.threadsLoading
  ) {
    uiStore.setThreadListScrollPosition(
      routeScrollKey.value,
      listScrollRef.value.scrollTop,
    )
  }
})
</script>
