<template>
  <div
    class="codex-card overflow-hidden rounded-xl border border-line bg-surface"
    aria-label="Codex 会话列表"
  >
    <button
      v-for="entry in decoratedThreads"
      :key="entry.thread.upstream_thread_id"
      type="button"
      class="group flex w-full items-center gap-3 border-b border-line border-l-2 px-4 py-3 text-left transition-colors last:border-b-0"
      :class="
        entry.thread.upstream_thread_id === selectedThreadId
          ? 'border-l-accent bg-surface-muted'
          : 'border-l-transparent bg-surface hover:bg-surface-muted/65'
      "
      :title="entry.title.full"
      @click="$emit('select', entry.thread.upstream_thread_id)"
    >
      <span
        class="grid size-8 shrink-0 place-items-center rounded-md border border-line bg-canvas text-ink-muted"
      >
        <MessageSquare class="size-3.5" aria-hidden="true" />
      </span>
      <span class="min-w-0 flex-1">
        <span
          class="block truncate text-[0.875rem] leading-5 font-medium text-ink"
        >
          {{ entry.title.summary }}
        </span>
        <span
          class="mt-0.5 flex items-center gap-2 text-xs leading-[1.125rem] text-ink-muted"
        >
          <span :class="toneClass(entry.status.tone)">{{
            entry.status.label
          }}</span>
        </span>
      </span>
      <ChevronRight
        class="size-4 shrink-0 text-ink-muted transition group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </button>
    <p
      v-if="threads.length === 0"
      class="m-0 py-10 text-center text-sm text-ink-muted"
    >
      当前项目还没有会话。
    </p>
  </div>
</template>

<script setup lang="ts">
import { ChevronRight, MessageSquare } from '@lucide/vue'
import type { CodexThread } from '~/types/codex-thread'
import {
  formatCodexThreadTitle,
  resolveCodexThreadStatus,
  codexStatusToneClass as toneClass,
} from '~/utils/codex-presentation'

const props = defineProps<{
  threads: CodexThread[]
  selectedThreadId?: string | null
}>()

defineEmits<{ select: [threadId: string] }>()

const approvalsStore = useCodexApprovalsStore()

const decoratedThreads = computed(() =>
  props.threads.map((thread) => ({
    thread,
    title: formatCodexThreadTitle(thread),
    status: resolveCodexThreadStatus(
      thread,
      approvalsStore.pendingForThread(thread.upstream_thread_id).length,
    ),
  })),
)
</script>
