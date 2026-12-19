<template>
  <section
    class="codex-page mx-auto grid w-full min-w-0 max-w-3xl grid-cols-1 gap-5"
  >
    <!-- C07: 手机端顶部返回严格退回项目列表同一层级 -->
    <CodexMobilePageHeader
      :title="workspace?.display_name || '项目详情'"
      :back-to="backRoute"
      :back-label="sourceTask ? '返回会话' : '所有项目'"
    />

    <header
      class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4"
      :class="{ 'max-md:hidden': !sourceTask && !workspace?.enabled }"
    >
      <div class="hidden min-w-0 md:block">
        <NuxtLink
          :to="backRoute"
          class="hidden min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-ink-muted no-underline hover:bg-surface-muted hover:text-ink md:inline-flex"
        >
          <ChevronLeft class="size-4" aria-hidden="true" />
          {{ sourceTask ? '返回会话' : '所有项目' }}
        </NuxtLink>
        <h1
          class="mt-1 mb-0 hidden truncate text-xl font-semibold text-ink md:block"
        >
          {{ workspace?.display_name || '项目详情' }}
        </h1>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <NuxtLink
          v-if="sourceTask"
          :to="projectList"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink no-underline hover:bg-surface-muted"
        >
          <ChevronLeft class="size-4" aria-hidden="true" />
          所有项目
        </NuxtLink>
        <BaseButton
          v-if="workspace?.enabled"
          size="md"
          class="min-h-11"
          @click="openTasks"
        >
          <ListTodo class="size-4" aria-hidden="true" />
          查看会话
        </BaseButton>
      </div>
    </header>

    <div
      v-if="workspace"
      class="divide-y divide-line rounded-xl border border-line bg-surface"
    >
      <div class="flex items-center justify-between gap-4 px-4 py-3.5 text-sm">
        <span class="text-ink-muted">项目可用性</span>
        <BaseBadge :tone="workspace.enabled ? 'success' : 'danger'">
          {{ workspace.enabled ? '可用' : '已停用' }}
        </BaseBadge>
      </div>
      <div class="flex items-center justify-between gap-4 px-4 py-3.5 text-sm">
        <span class="text-ink-muted">默认分支</span>
        <span
          v-if="workspace.default_branch?.trim()"
          class="break-all font-mono text-xs text-ink"
        >
          {{ workspace.default_branch }}
        </span>
        <span v-else class="text-xs text-ink-muted"> 未检测到 Git 分支 </span>
      </div>
      <div class="flex items-center justify-between gap-4 px-4 py-3.5 text-sm">
        <span class="text-ink-muted">隔离工作树</span>
        <span class="text-xs text-ink">
          {{
            !workspace.default_branch?.trim()
              ? '不适用（无 Git 分支）'
              : workspace.worktree_policy.enabled
                ? '已开启'
                : '未开启'
          }}
        </span>
      </div>
      <div class="flex items-center justify-between gap-4 px-4 py-3.5 text-sm">
        <span class="text-ink-muted">本机工作区标识</span>
        <code class="truncate font-mono text-xs text-ink-muted">{{
          workspace.agent_workspace_key
        }}</code>
      </div>
    </div>
    <AppSkeleton v-else-if="loading" class="h-48" />
    <AppAlert
      v-if="loadError"
      variant="danger"
      title="项目详情不可用"
      :description="loadError"
    >
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="loading"
        @click="loadProject"
        >重试</BaseButton
      >
    </AppAlert>
  </section>
</template>

<script setup lang="ts">
import { ChevronLeft, ListTodo } from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import {
  LOGIN_ROUTE,
  CODEX_PROJECTS_ROUTE,
  CODEX_TASKS_ROUTE,
  buildCodexTasksRoute,
} from '~/types/routes'

definePageMeta({
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexRead],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: 'Codex 项目详情',
})

const route = useRoute()
const sessionStore = useCodexSessionStore()
const workspaceId = computed(() => String(route.params.workspaceId || ''))
const hostId = computed(() =>
  typeof route.query.hostId === 'string' ? route.query.hostId : undefined,
)
const sourceTask = computed(() => {
  const source = route.query.returnTo
  return typeof source === 'string' &&
    source.startsWith(`${CODEX_TASKS_ROUTE}/`) &&
    !source.includes('\\')
    ? source
    : null
})
const projectList = computed(() =>
  hostId.value
    ? `${CODEX_PROJECTS_ROUTE}?hostId=${encodeURIComponent(hostId.value)}`
    : CODEX_PROJECTS_ROUTE,
)
const backRoute = computed(() => sourceTask.value ?? projectList.value)
const loading = ref(true)
const loadError = ref('')
const workspace = computed(() => {
  const item = sessionStore.projection.workspacesById[workspaceId.value]
  return item &&
    item.host_id === hostId.value &&
    item.host_id === sessionStore.selectedHostId
    ? item
    : null
})
const openTasks = async (): Promise<void> => {
  if (
    !workspace.value?.enabled ||
    !sessionStore.restoreWorkspace(workspaceId.value)
  )
    return
  await navigateTo(
    buildCodexTasksRoute({
      hostId: workspace.value?.host_id,
      workspaceId: workspaceId.value,
    }),
  )
}

const loadProject = async (): Promise<void> => {
  loading.value = true
  loadError.value = ''
  try {
    const restored = await sessionStore.restoreRouteSelection({
      hostId: hostId.value,
      workspaceId: workspaceId.value,
    })
    if (!restored && !workspace.value)
      loadError.value =
        sessionStore.selectionError || '项目不存在或当前账号不可见。'
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '请稍后重试。'
  } finally {
    loading.value = false
  }
}

onMounted(loadProject)
watch([hostId, workspaceId], loadProject)
</script>
