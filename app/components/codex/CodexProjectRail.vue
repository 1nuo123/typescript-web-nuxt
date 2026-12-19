<template>
  <aside
    class="codex-navigation flex min-h-0 min-w-0 flex-col"
    aria-label="Codex 项目导航"
  >
    <header class="codex-brand flex h-11 shrink-0 items-center gap-2 px-3">
      <span
        class="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-canvas"
      >
        <TerminalSquare class="size-3.5" aria-hidden="true" />
      </span>
      <strong class="min-w-0 truncate text-sm tracking-tight"
        >Codex <span class="font-normal text-ink-muted">Remote</span></strong
      >

      <div class="ml-auto flex shrink-0 items-center gap-0.5">
        <NuxtLink
          :to="PUBLIC_HOME_ROUTE"
          class="grid size-8 shrink-0 place-items-center rounded-md text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
          title="返回首页工作台"
          aria-label="返回首页工作台"
        >
          <Home class="size-4" aria-hidden="true" />
        </NuxtLink>
        <NuxtLink
          v-if="authStore.canScope(AuthScope.CodexApprove)"
          :to="CODEX_APPROVALS_ROUTE"
          class="relative grid size-8 shrink-0 place-items-center rounded-md text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
          title="审批中心"
          aria-label="审批中心"
          @click="$emit('navigate')"
        >
          <ShieldAlert class="size-4" aria-hidden="true" />
          <span
            v-if="approvalsStore.pending.length"
            class="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-warning px-1 text-[0.5625rem] font-bold leading-4 text-white"
          >
            {{ approvalsStore.pending.length }}
          </span>
        </NuxtLink>
      </div>
    </header>

    <div class="grid shrink-0 gap-1.5 px-3 pb-1.5">
      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5">
        <label class="relative block min-w-0">
          <span class="sr-only">选择电脑</span>
          <span
            class="pointer-events-none absolute top-1/2 left-2.5 size-2 -translate-y-1/2 rounded-full"
            :class="hostDotClass"
            aria-hidden="true"
          />
          <select
            :value="sessionStore.selectedHostId || ''"
            class="h-8 w-full min-w-0 appearance-none rounded-md border border-line bg-surface pr-7 pl-6 text-xs outline-none"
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
          />
        </label>
        <button
          type="button"
          class="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
          :disabled="!canCreateConversation || sessionStore.creatingThread"
          :aria-busy="sessionStore.creatingThread"
          :title="sessionStore.createThreadBlockReason || '新建会话'"
          @click="startConversation"
        >
          <LoaderCircle
            v-if="sessionStore.creatingThread"
            class="size-3.5 animate-spin"
            aria-hidden="true"
          />
          <SquarePen v-else class="size-3.5" aria-hidden="true" />
          <span>{{ sessionStore.creatingThread ? '准备中' : '新建' }}</span>
        </button>
      </div>

      <AppAlert
        v-if="hostSelectionError"
        variant="danger"
        title="操作未完成"
        :description="hostSelectionError"
      />
    </div>

    <div class="codex-projects min-h-0 shrink-0 overflow-y-auto px-3 py-1">
      <div class="flex items-center justify-between gap-2 px-1.5 pb-1">
        <p class="m-0 text-[0.6875rem] font-semibold text-ink-muted uppercase">
          项目
        </p>
        <NuxtLink
          :to="CODEX_PROJECTS_ROUTE"
          class="px-1.5 py-0.5 text-[0.6875rem] font-medium text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
          title="项目管理"
          @click="$emit('navigate')"
        >
          管理
        </NuxtLink>
      </div>
      <div class="grid gap-0.5">
        <div
          v-for="workspace in enabledWorkspaces"
          :key="workspace.workspace_id"
          class="group grid min-w-0 grid-cols-[minmax(0,1fr)_1.75rem] items-center rounded-md"
          :class="
            workspace.workspace_id === sessionStore.selectedWorkspaceId
              ? 'border-l-2 border-accent bg-surface-muted'
              : 'border-l-2 border-transparent'
          "
        >
          <button
            type="button"
            class="flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-left text-[0.8125rem] hover:bg-surface-muted"
            :class="
              workspace.workspace_id === sessionStore.selectedWorkspaceId
                ? 'font-medium text-ink'
                : 'text-ink-muted hover:text-ink'
            "
            :aria-current="
              workspace.workspace_id === sessionStore.selectedWorkspaceId
                ? 'true'
                : undefined
            "
            @click="selectWorkspace(workspace.workspace_id)"
          >
            <Folder
              class="size-3.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
            <span class="truncate">{{ workspace.display_name }}</span>
          </button>
          <button
            v-if="authStore.canScope(AuthScope.CodexOperate)"
            type="button"
            class="grid size-7 place-items-center rounded-md text-ink-muted opacity-0 hover:bg-elevated hover:text-ink group-hover:opacity-100 focus-visible:opacity-100"
            :class="workspace.is_pinned ? 'opacity-100' : ''"
            :title="workspace.is_pinned ? '取消置顶项目' : '置顶项目'"
            :aria-label="workspace.is_pinned ? '取消置顶项目' : '置顶项目'"
            @click="toggleWorkspacePin(workspace)"
          >
            <PinOff
              v-if="workspace.is_pinned"
              class="size-3.5"
              aria-hidden="true"
            />
            <Pin v-else class="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <slot />

    <!-- F03: 底部只保留设置，去除与顶部重复的搜索与已归档入口 -->
    <nav
      v-if="authStore.canScope(AuthScope.CodexHostManage)"
      class="codex-navigation-footer flex shrink-0 items-center justify-between gap-1 border-t border-line px-3 py-1.5"
      aria-label="Codex 设置导航"
    >
      <NuxtLink
        :to="CODEX_SETTINGS_ROUTE"
        class="flex min-h-9 flex-1 items-center justify-start gap-2 rounded-md px-2 text-xs text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
        @click="$emit('navigate')"
      >
        <Settings2 class="size-3.5" aria-hidden="true" />
        电脑与通知设置
      </NuxtLink>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import {
  ChevronDown,
  Folder,
  Home,
  LoaderCircle,
  Pin,
  PinOff,
  Settings2,
  ShieldAlert,
  SquarePen,
  TerminalSquare,
} from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import { CodexHostStatus } from '~/types/codex-host'
import {
  CODEX_APPROVALS_ROUTE,
  CODEX_PROJECTS_ROUTE,
  CODEX_SETTINGS_ROUTE,
  PUBLIC_HOME_ROUTE,
  buildCodexTasksRoute,
} from '~/types/routes'
import { formatCodexHostStatusLabel } from '~/utils/codex-presentation'

const emit = defineEmits<{
  navigate: []
}>()

const sessionStore = useCodexSessionStore()
const approvalsStore = useCodexApprovalsStore()
const authStore = useAuthStore()
const {
  taskRouteFilters,
  canCreate: canCreateConversation,
  createConversation,
} = useCodexTaskNavigation()
const enabledWorkspaces = computed(() =>
  sessionStore.workspaces.filter((workspace) => workspace.enabled),
)
const hostDotClass = computed(() => {
  const status = sessionStore.selectedHost?.status
  if (status === CodexHostStatus.Online) return 'bg-success'
  if (status === CodexHostStatus.Incompatible) return 'bg-warning'
  return 'bg-ink-muted'
})

const hostSelectionError = ref('')

const toggleWorkspacePin = async (
  workspace: (typeof enabledWorkspaces.value)[number],
) => {
  hostSelectionError.value = ''
  try {
    await sessionStore.updateWorkspacePin(workspace, !workspace.is_pinned)
  } catch {
    hostSelectionError.value = '更新项目置顶失败，请重试。'
  }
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
  emit('navigate')
  await navigateTo(
    buildCodexTasksRoute({
      hostId,
      workspaceId: sessionStore.selectedWorkspaceId ?? undefined,
      ...taskRouteFilters(),
    }),
  )
}

const selectWorkspace = async (workspaceId: string): Promise<void> => {
  sessionStore.selectWorkspace(workspaceId)
  try {
    await sessionStore.loadThreads(workspaceId)
    hostSelectionError.value = ''
  } catch {
    hostSelectionError.value = '项目会话加载失败，请重新选择项目。'
    return
  }
  if (sessionStore.selectedWorkspaceId !== workspaceId) return
  emit('navigate')
  await navigateTo(
    buildCodexTasksRoute({
      hostId: sessionStore.selectedHostId ?? undefined,
      workspaceId,
      ...taskRouteFilters(),
    }),
  )
}

const startConversation = () => {
  emit('navigate')
  return createConversation()
}
</script>
