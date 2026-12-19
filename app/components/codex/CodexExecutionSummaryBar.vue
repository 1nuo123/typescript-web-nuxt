<template>
  <div class="codex-execution-summary-bar min-w-0">
    <div class="flex min-w-0 items-center justify-between gap-2">
      <button
        type="button"
        class="inline-flex min-h-8 max-w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
        :aria-expanded="detailsOpen"
        @click="detailsOpen = !detailsOpen"
      >
        <FolderGit2 class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="truncate font-medium text-ink">{{ projectLabel }}</span>
        <span aria-hidden="true">·</span>
        <span
          class="truncate"
          :class="permissionInfo.confirmed ? '' : 'text-warning'"
        >
          {{ permissionInfo.shortLabel }}
        </span>
        <ChevronDown
          class="size-3.5 shrink-0 transition-transform"
          :class="detailsOpen ? 'rotate-180' : ''"
          aria-hidden="true"
        />
      </button>

      <slot name="trailing" />
    </div>

    <section
      v-if="detailsOpen"
      class="mt-1.5 mb-2 grid max-h-[min(18rem,35dvh)] gap-2 overflow-y-auto rounded-xl border border-line bg-canvas p-3 text-xs"
      aria-label="当前执行范围与运行配置"
    >
      <dl class="m-0 grid gap-1.5 sm:grid-cols-2">
        <div class="flex min-w-0 items-center justify-between gap-2 sm:block">
          <dt class="text-ink-muted">电脑</dt>
          <dd class="m-0 min-w-0 break-words font-medium text-ink">
            {{ host?.display_name || '未确认电脑' }}
            <span v-if="host" class="font-normal text-ink-muted">
              · {{ formatCodexHostStatusLabel(host.status, host.connected) }}
            </span>
          </dd>
        </div>
        <div class="flex min-w-0 items-center justify-between gap-2 sm:block">
          <dt class="text-ink-muted">项目运行位置设置</dt>
          <dd class="m-0 min-w-0 break-words font-medium text-ink">
            {{ runLocationLabel }}
          </dd>
        </div>
        <div class="flex min-w-0 items-center justify-between gap-2 sm:block">
          <dt class="text-ink-muted">
            {{
              preferences?.applied_state === 'next_turn'
                ? '下一轮模型与强度'
                : '项目模型与强度'
            }}
          </dt>
          <dd class="m-0 min-w-0 break-words font-medium text-ink">
            {{ effectiveModelSummary }}
          </dd>
        </div>
        <div class="flex min-w-0 items-center justify-between gap-2 sm:block">
          <dt class="text-ink-muted">
            {{
              preferences?.applied_state === 'next_turn'
                ? '下一轮访问权限'
                : '访问权限'
            }}
          </dt>
          <dd class="m-0 min-w-0 break-words font-medium text-ink">
            {{ permissionInfo.fullLabel }}
          </dd>
        </div>
      </dl>

      <p
        v-if="preferences?.requested"
        class="m-0 break-words text-xs leading-5 text-ink-muted"
      >
        项目请求 · {{ preferences.requested.model || '继承本机模型' }} ·
        {{ preferences.requested.reasoning_effort || '继承本机强度' }} ·
        {{
          formatCodexRequestedPermissionLabel(
            preferences.requested.permission_mode,
          )
        }}
      </p>
      <p
        v-if="thread?.model || thread?.reasoning_effort"
        class="m-0 break-words text-xs leading-5 text-ink-muted"
      >
        会话记录 · {{ thread.model || '模型待确认' }} ·
        {{ thread.reasoning_effort || '强度待确认' }}
      </p>
      <p
        v-if="differenceNote"
        class="m-0 text-[0.6875rem] leading-5 text-warning"
      >
        {{ differenceNote }}
      </p>

      <div
        class="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"
      >
        <span class="font-mono text-[0.6875rem] text-ink-muted">
          {{ permissionInfo.rawLabel }}
        </span>
        <NuxtLink
          v-if="settingsRoute"
          :to="settingsRoute"
          class="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-accent no-underline hover:bg-surface-muted"
        >
          <Settings2 class="size-3.5" aria-hidden="true" />
          调整运行设置
        </NuxtLink>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown, FolderGit2, Settings2 } from '@lucide/vue'
import type { CodexHost } from '~/types/codex-host'
import type { CodexThread } from '~/types/codex-thread'
import type { CodexWorkspace } from '~/types/codex-workspace'
import { buildCodexExecutionSettingsRoute } from '~/types/routes'
import {
  formatCodexHostStatusLabel,
  formatCodexPermissionPresentation,
  formatCodexRequestedPermissionLabel,
} from '~/utils/codex-presentation'

const props = withDefaults(
  defineProps<{
    host: CodexHost | null
    workspace: CodexWorkspace | null
    thread?: CodexThread | null
    canOperate?: boolean
    returnTo?: string
  }>(),
  {
    thread: null,
    canOperate: false,
    returnTo: undefined,
  },
)

const detailsOpen = ref(false)

const preferences = computed(
  () => props.workspace?.execution_preferences ?? null,
)

const permissionInfo = computed(() =>
  formatCodexPermissionPresentation(preferences.value),
)

const projectLabel = computed(
  () => props.workspace?.display_name || '正在定位项目',
)

const runLocationLabel = computed(() => {
  if (!props.workspace) return '待确认'
  const mode = props.workspace.worktree_policy.enabled
    ? '隔离工作树'
    : '本机项目目录'
  const branch = props.workspace.worktree_policy.enabled
    ? props.workspace.worktree_policy.base_branch
    : props.workspace.default_branch
  return branch ? `${mode} · ${branch}` : mode
})

const effectiveModelSummary = computed(() => {
  const pref = preferences.value
  if (!pref || !permissionInfo.value.confirmed) return '配置待确认'
  return `${pref.model || '本机默认模型'} · ${pref.reasoning_effort || '本机默认强度'}`
})

const differenceNote = computed(() => {
  const pref = preferences.value
  if (pref?.error) return pref.error
  if (pref?.applied_state === 'blocked') return '本机限制了当前项目的运行设置。'
  if (pref?.applied_state === 'saved') return '设置已保存，等待本机确认。'
  if (pref?.applied_state === 'next_turn')
    return '本机确认将在下一轮应用这些设置。'
  return ''
})

const settingsRoute = computed(() => {
  if (!props.canOperate || !props.workspace) return null
  return buildCodexExecutionSettingsRoute({
    hostId: props.host?.host_id ?? props.workspace.host_id,
    workspaceId: props.workspace.workspace_id,
    returnTo: props.returnTo,
  })
})
</script>
