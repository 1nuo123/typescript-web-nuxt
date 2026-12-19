<template>
  <div
    class="codex-surface codex-shell grid h-dvh min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-canvas text-ink"
    :class="{
      'codex-shell--low-height': isLowHeight,
      'codex-shell--very-low-height': isVeryLowHeight,
    }"
  >
    <div data-codex-overlay-inert class="min-w-0">
      <CodexConnectionBanner
        :history-status="realtimeStore.historyStatus"
        :status="status"
        :reconnect-attempt="reconnectAttempt"
        :error="lastError"
        :last-close="lastClose"
        :host="sessionStore.selectedHost"
        @retry-history="sessionStore.retrySelectedHistory()"
      />
    </div>

    <div
      class="codex-shell-body relative row-start-2 grid min-h-0 min-w-0 overflow-hidden"
      :class="shellBodyClasses"
    >
      <!-- 桌面停靠左侧栏（剩余阅读宽度 >= 640px 且非低高度） -->
      <div
        v-if="showDockedRail"
        id="codex-navigation"
        data-codex-overlay-inert
        class="flex min-h-0 min-w-0 overflow-hidden"
      >
        <CodexProjectRail class="w-full">
          <CodexConversationSidebar />
        </CodexProjectRail>
      </div>

      <!-- 始终保持单一持久化 <main> 容器，跨断点切换永不卸载 <slot />（修复 R04 / L03 / L05） -->
      <main
        data-codex-overlay-inert
        class="codex-main relative min-h-0 min-w-0 overflow-hidden bg-surface"
      >
        <button
          v-if="!isMobile"
          type="button"
          class="codex-navigation-toggle"
          :aria-expanded="showDockedRail || isRailDrawerOpen"
          aria-controls="codex-navigation"
          :aria-label="showDockedRail ? '收起导航' : '展开导航'"
          :title="showDockedRail ? '收起导航' : '展开导航'"
          @click="toggleNavigation"
        >
          <PanelLeft class="size-4" aria-hidden="true" />
        </button>
        <slot />
      </main>

      <!-- 平板 / 低高度横屏覆盖式侧栏抽屉（含 L04 焦点锁与背景 inert） -->
      <div
        v-if="isRailDrawerOpen"
        ref="railDrawerRef"
        class="codex-rail-drawer fixed inset-0 z-40 flex"
        role="dialog"
        aria-modal="true"
        aria-label="项目与会话导航"
        tabindex="-1"
      >
        <button
          type="button"
          tabindex="-1"
          class="fixed inset-0 border-0 bg-[rgb(15_18_24/0.45)]"
          aria-label="关闭导航抽屉"
          @click="closeRailDrawer"
        />
        <div
          id="codex-navigation"
          class="relative z-10 flex h-full w-[min(86vw,320px)] min-w-0 flex-col bg-canvas shadow-pop"
        >
          <CodexProjectRail class="h-full w-full" @navigate="closeRailDrawer">
            <CodexConversationSidebar @select-thread="closeRailDrawer" />
          </CodexProjectRail>
        </div>
      </div>

      <!-- 上下文面板：>=1024 非低高度停靠并排，平板受限宽度右抽屉，手机/低高度全屏 -->
      <CodexContextPanel
        v-if="uiStore.contextPanelOpen"
        :presentation="contextPresentation"
        :inert="isRailDrawerOpen || undefined"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import {
  buildCodexTasksRoute,
  buildCodexTaskRoute,
  CODEX_TASKS_ROUTE,
} from '~/types/routes'
import { PanelLeft } from '@lucide/vue'
import { UI_SURFACE_CLASS } from '~/utils/ui-surface'
import { AuthScope, AuthSessionStatus } from '~/types/auth'
import {
  formatCodexThreadTitle,
  writeCodexLastRouteHint,
} from '~/utils/codex-presentation'

provide(UI_SURFACE_CLASS, 'codex-surface')

const authStore = useAuthStore()
const sessionStore = useCodexSessionStore()
const realtimeStore = useCodexRealtimeStore()
const approvalsStore = useCodexApprovalsStore()
const uiStore = useCodexUiStore()
const experienceFlags = useCodexExperienceFeatureFlags()
const route = useRoute()
const { status, reconnectAttempt, lastError, lastClose } =
  storeToRefs(realtimeStore)
const { width, isMobile, isLowHeight, isVeryLowHeight } = useBreakpoints()

// L05: >= 1024 且非低高度时上下文面板停靠并排；768..1023 采用受限宽度侧抽屉；手机/低高度全屏
const contextPresentation = computed<'docked' | 'drawer' | 'fullscreen'>(() => {
  if (isMobile.value || isLowHeight.value) return 'fullscreen'
  if (width.value >= 1024) return 'docked'
  return 'drawer'
})

const isContextDocked = computed(
  () => uiStore.contextPanelOpen && contextPresentation.value === 'docked',
)
const useRailDrawer = computed(
  () => isLowHeight.value || width.value < (isContextDocked.value ? 1360 : 920),
)
const showDockedRail = computed(
  () => !isMobile.value && !useRailDrawer.value && !uiStore.navigationCollapsed,
)
const isRailDrawerOpen = ref(false)
const toggleNavigation = () => {
  if (useRailDrawer.value) isRailDrawerOpen.value = !isRailDrawerOpen.value
  else uiStore.toggleNavigation()
}
const shellBodyClasses = computed(() =>
  isMobile.value
    ? 'grid-cols-1'
    : {
        'codex-desktop': true,
        'codex-desktop--focused': !showDockedRail.value,
        'codex-desktop--context': isContextDocked.value,
      },
)

const railDrawerRef = ref<HTMLElement | null>(null)
const closeRailDrawer = (): void => {
  isRailDrawerOpen.value = false
}

useCodexOverlayFocusTrap({
  active: isRailDrawerOpen,
  container: railDrawerRef,
  onEscape: closeRailDrawer,
})

// 抽屉只属于当前视口，收起它不应覆盖用户对桌面导航的选择。
watch(
  [
    isMobile,
    useRailDrawer,
    contextPresentation,
    () => uiStore.contextPanelOpen,
    () => route.path,
  ],
  closeRailDrawer,
)

const focusSearch = async (event: KeyboardEvent) => {
  if (
    !(event.ctrlKey || event.metaKey) ||
    event.key.toLowerCase() !== 'k' ||
    isMobile.value ||
    event.defaultPrevented ||
    (document.querySelector('[aria-modal="true"]') && !isRailDrawerOpen.value)
  )
    return
  event.preventDefault()
  if (!showDockedRail.value && !isRailDrawerOpen.value) toggleNavigation()
  await nextTick()
  await nextTick()
  const search = document.querySelector<HTMLInputElement>(
    '#codex-thread-search',
  )
  search?.focus()
  search?.select()
}
onMounted(() => window.addEventListener('keydown', focusSearch))
onBeforeUnmount(() => window.removeEventListener('keydown', focusSearch))

// 仅记录当前账号已确认的项目和会话，排除临时编辑、搜索和审查参数。
watchEffect(() => {
  const subjectId = authStore.principal?.subject_id
  const workspace = sessionStore.selectedWorkspace
  const hostId = sessionStore.selectedHostId
  if (
    !subjectId ||
    !workspace ||
    !hostId ||
    route.query.compose ||
    (route.query.hostId && route.query.hostId !== hostId) ||
    (route.query.workspaceId &&
      route.query.workspaceId !== workspace.workspace_id)
  )
    return
  const scope = { hostId, workspaceId: workspace.workspace_id }
  const thread = route.params.threadId ? sessionStore.selectedThread : null
  if (
    route.path !== CODEX_TASKS_ROUTE &&
    (!thread ||
      route.params.threadId !== thread.upstream_thread_id ||
      thread.host_id !== hostId ||
      thread.workspace_id !== scope.workspaceId ||
      !route.path.startsWith(CODEX_TASKS_ROUTE + '/'))
  )
    return
  writeCodexLastRouteHint(subjectId, {
    path: thread
      ? buildCodexTaskRoute(thread.upstream_thread_id, scope)
      : buildCodexTasksRoute(scope),
    workspaceName: workspace.display_name,
    threadTitle: thread
      ? formatCodexThreadTitle(thread, 32).summary
      : undefined,
  })
})

if (import.meta.client) useCodexRealtime()

onMounted(async () => {
  if (authStore.canScope(AuthScope.CodexApprove)) {
    void approvalsStore.load().catch((error) => {
      useClientLogger().capture(error, {
        code: 'codex.approvals.initial_load_failed',
      })
    })
  }
  if (!sessionStore.hosts.length) {
    await sessionStore.loadHosts().catch((error) => {
      useClientLogger().capture(error, {
        code: 'codex.navigation.initial_load_failed',
      })
    })
  }
})

watch(
  () => sessionStore.selectedHostId,
  (current, previous) => {
    if (previous && current !== previous) uiStore.clearTransientUi()
  },
)

watch(
  () => authStore.isAuthenticated,
  (authenticated) => {
    const terminalStatuses = [
      AuthSessionStatus.Anonymous,
      AuthSessionStatus.Disabled,
      AuthSessionStatus.Forbidden,
      AuthSessionStatus.Revoked,
      AuthSessionStatus.Reused,
    ]
    if (!authenticated && terminalStatuses.includes(authStore.status)) {
      sessionStore.clearSession()
      realtimeStore.clearRealtime()
      approvalsStore.clear()
      experienceFlags.reset()
      uiStore.clearUi()
    }
  },
)
</script>
