<template>
  <section
    class="codex-page mx-auto grid w-full min-w-0 max-w-5xl grid-cols-1 gap-5"
  >
    <CodexMobilePageHeader title="项目管理" :back-to="backToTasksRoute" />
    <header
      class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4"
    >
      <div>
        <h1 class="m-0 hidden text-2xl font-bold md:block">项目管理</h1>
        <p class="mt-0 mb-0 text-sm text-ink-muted md:mt-1">
          查看所选电脑的项目可用性、Git 分支与隔离工作树策略
        </p>
      </div>
      <NuxtLink
        :to="backToTasksRoute"
        class="hidden min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink no-underline hover:bg-surface-muted md:inline-flex"
      >
        <ArrowLeft class="size-3.5" aria-hidden="true" />
        返回会话
      </NuxtLink>
    </header>

    <div class="rounded-xl border border-line bg-surface p-4">
      <BaseSelect
        :model-value="sessionStore.selectedHostId || ''"
        label="所属电脑"
        :options="hostOptions"
        :disabled="loading"
        @update:model-value="selectComputer"
      />
    </div>

    <AppAlert
      v-if="loadError"
      variant="danger"
      title="项目列表读取失败"
      :description="loadError"
    >
      <BaseButton size="sm" variant="secondary" @click="loadProjects()"
        >重试</BaseButton
      >
    </AppAlert>
    <AppAlert
      v-if="policyError"
      variant="danger"
      title="隔离工作树设置未保存"
      :description="policyError"
    />
    <BaseLoading v-if="loading" label="正在读取项目" />
    <p
      v-else-if="!loadError && !sessionStore.workspaces.length"
      class="text-sm text-ink-muted"
    >
      {{ sessionStore.hosts.length ? '这台电脑暂无项目。' : '尚未登记电脑。' }}
    </p>
    <div
      v-else-if="!loadError"
      class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      <article
        v-for="workspace in sessionStore.workspaces"
        :key="workspace.workspace_id"
        class="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
      >
        <NuxtLink
          :to="
            buildCodexProjectRoute(workspace.workspace_id, {
              hostId: workspace.host_id,
            })
          "
          class="group flex min-h-11 items-start gap-3 no-underline"
        >
          <span
            class="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-canvas"
          >
            <FolderGit2 class="size-4 text-ink-muted" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-2">
              <strong class="truncate text-sm font-semibold text-ink">{{
                workspace.display_name
              }}</strong>
              <BaseBadge :tone="workspace.enabled ? 'success' : 'neutral'">
                {{ workspace.enabled ? '可用' : '已停用' }}
              </BaseBadge>
            </span>
            <!-- C07: 拆开可用性与分支信息，仅有效分支展示为明确分支名 -->
            <span class="mt-1.5 block text-xs text-ink-muted">
              <template v-if="workspace.default_branch?.trim()">
                默认分支：<code class="break-all font-mono text-ink">{{
                  workspace.default_branch
                }}</code>
              </template>
              <template v-else>未检测到 Git 分支</template>
            </span>
          </span>
          <ChevronRight
            class="mt-2 size-4 shrink-0 text-ink-muted transition group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </NuxtLink>

        <!-- C07: 明确工作树隔离说明；无执行能力或已停用项目不展示可误导用户的开关 -->
        <div
          class="grid gap-1.5 border-t border-line pt-3 text-xs text-ink-muted"
        >
          <label
            v-if="canConfigureWorktree(workspace)"
            class="flex min-h-9 cursor-pointer items-center justify-between gap-2"
          >
            <span class="font-medium text-ink">隔离工作树</span>
            <input
              type="checkbox"
              :checked="workspace.worktree_policy.enabled"
              aria-label="启用隔离工作树"
              :disabled="savingWorkspaces.has(workspace.workspace_id)"
              @change="toggleIsolation(workspace, $event)"
            />
          </label>
          <div v-else class="flex items-center justify-between gap-2">
            <span>隔离工作树</span>
            <span>{{
              workspace.worktree_policy.enabled ? '已开启' : '未开启'
            }}</span>
          </div>
          <p class="m-0 text-[0.6875rem] leading-4 text-ink-muted">
            {{ worktreeHint(workspace) }}
          </p>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronRight, FolderGit2 } from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import {
  CodexCapabilityCode,
  CodexHostCompatibilityState,
  CodexHostStatus,
} from '~/types/codex-host'
import type { CodexWorkspace } from '~/types/codex-workspace'
import {
  LOGIN_ROUTE,
  CODEX_TASKS_ROUTE,
  buildCodexProjectRoute,
  buildCodexTaskRoute,
  buildCodexTasksRoute,
} from '~/types/routes'

definePageMeta({
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexRead],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: 'Codex 项目',
})

const authStore = useAuthStore()
const sessionStore = useCodexSessionStore()
const route = useRoute()

const hostCanExecute = computed(() => {
  const host = sessionStore.selectedHost
  return (
    host?.status === CodexHostStatus.Online &&
    host.connected &&
    host.capabilities.items.some(
      (item) => item.code === CodexCapabilityCode.TurnStart,
    ) &&
    host.compatibility.state === CodexHostCompatibilityState.Compatible
  )
})

const canConfigureWorktree = (workspace: CodexWorkspace): boolean =>
  workspace.enabled &&
  Boolean(workspace.default_branch?.trim()) &&
  hostCanExecute.value &&
  authStore.canScope(AuthScope.CodexOperate)

const worktreeHint = (workspace: CodexWorkspace): string => {
  if (!workspace.enabled) return '项目已停用，当前不可修改工作树策略。'
  if (!workspace.default_branch?.trim())
    return '当前目录未识别到 Git 分支，不支持工作树隔离。'
  if (!hostCanExecute.value)
    return '所属电脑离线或暂不支持执行，无法调整工作树策略。'
  if (!authStore.canScope(AuthScope.CodexOperate)) {
    return '当前账号仅有只读权限，不可更改策略。'
  }
  return workspace.worktree_policy.enabled
    ? '新任务将在独立 Git 工作树中运行，避免污染主目录。'
    : '开启后将在独立 Git 工作树中执行变更。'
}

const backToTasksRoute = computed(() => {
  const returnTo = route.query.returnTo
  if (
    typeof returnTo === 'string' &&
    returnTo.startsWith(`${CODEX_TASKS_ROUTE}/`) &&
    !returnTo.includes('\\')
  )
    return returnTo
  const thread = sessionStore.selectedThread
  if (thread) {
    return buildCodexTaskRoute(thread.upstream_thread_id, {
      hostId: thread.host_id,
      workspaceId: thread.workspace_id,
    })
  }
  return buildCodexTasksRoute({
    hostId: sessionStore.selectedHostId ?? undefined,
    workspaceId: sessionStore.selectedWorkspaceId ?? undefined,
  })
})
const hostOptions = computed(() =>
  sessionStore.hosts.map((host) => ({
    value: host.host_id,
    label: host.display_name,
  })),
)

const savingWorkspaces = reactive(new Set<string>())
const policyError = ref('')
const loadError = ref('')
const loading = ref(false)

const toggleIsolation = async (
  workspace: CodexWorkspace,
  event: Event,
): Promise<void> => {
  const input = event.target as HTMLInputElement
  const enabled = input.checked
  input.checked = workspace.worktree_policy.enabled
  const id = workspace.workspace_id
  if (!canConfigureWorktree(workspace) || savingWorkspaces.has(id)) return
  if (
    !enabled &&
    !window.confirm('关闭隔离工作树不会立即删除现有工作树，是否继续？')
  )
    return
  policyError.value = ''
  savingWorkspaces.add(id)
  try {
    await sessionStore.updateWorkspaceIsolation(workspace, enabled)
  } catch (error) {
    if (sessionStore.selectedHostId === workspace.host_id) {
      policyError.value =
        error instanceof Error ? error.message : '请核对项目权限后重试。'
    }
  } finally {
    savingWorkspaces.delete(id)
  }
}

const loadProjects = async (hostId?: string): Promise<void> => {
  if (loading.value) return
  loading.value = true
  loadError.value = ''
  policyError.value = ''
  try {
    if (!hostId) await sessionStore.loadHosts()
    const target =
      hostId ??
      (typeof route.query.hostId === 'string'
        ? route.query.hostId
        : sessionStore.selectedHostId) ??
      sessionStore.hosts[0]?.host_id
    if (target && target !== sessionStore.selectedHostId) {
      if (!sessionStore.hosts.some((host) => host.host_id === target))
        throw new Error('请求的电脑不存在或不可见。')
      await sessionStore.selectHost(target)
    } else if (target) {
      await sessionStore.loadWorkspaces()
    }
  } catch (error) {
    loadError.value =
      error instanceof Error
        ? error.message
        : sessionStore.selectionError || '请稍后重试。'
  } finally {
    loading.value = false
  }
}

const selectComputer = async (hostId: string): Promise<void> => {
  if (loading.value || hostId === sessionStore.selectedHostId) return
  await loadProjects(hostId)
  if (!loadError.value)
    await navigateTo(
      { path: route.path, query: { ...route.query, hostId } },
      { replace: true },
    )
}

onMounted(() => loadProjects())
</script>
