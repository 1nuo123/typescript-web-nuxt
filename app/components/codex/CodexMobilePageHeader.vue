<template>
  <header
    class="codex-mobile-page-header -mx-4 -mt-4 mb-4 flex min-h-14 items-center gap-2 border-b border-line bg-surface px-2.5 pt-[env(safe-area-inset-top)]"
  >
    <NuxtLink
      :to="resolvedBackRoute"
      class="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-muted no-underline hover:bg-surface-muted hover:text-ink"
      :title="resolvedBackLabel"
      :aria-label="resolvedBackLabel"
    >
      <ArrowLeft class="size-4.5" aria-hidden="true" />
      <span v-if="backLabel">{{ backLabel }}</span>
    </NuxtLink>
    <div class="min-w-0 flex-1">
      <strong class="block truncate text-sm font-semibold text-ink">{{
        title
      }}</strong>
      <span v-if="subtitle" class="block truncate text-xs text-ink-muted">{{
        subtitle
      }}</span>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { buildCodexTaskRoute, buildCodexTasksRoute } from '~/types/routes'

const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    backTo?: string
    backLabel?: string
  }>(),
  {
    subtitle: '',
    backTo: undefined,
    backLabel: undefined,
  },
)

const sessionStore = useCodexSessionStore()
const route = useRoute()

const resolvedBackLabel = computed(() => props.backLabel || '返回 Remote')

const resolvedBackRoute = computed(() => {
  if (props.backTo) return props.backTo
  const returnTo = route.query.returnTo
  if (
    typeof returnTo === 'string' &&
    returnTo.startsWith('/codex/') &&
    !returnTo.includes('\\')
  ) {
    return returnTo
  }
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
</script>
