<template>
  <section
    class="codex-turn-process px-1 py-1"
    :data-codex-process-group="group.key"
  >
    <details
      class="codex-process min-w-0 max-w-full rounded-lg"
      :open="expanded"
      @toggle="onToggle"
    >
      <summary
        class="codex-process-summary flex min-h-9 min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-ink-muted hover:bg-surface-muted hover:text-ink"
      >
        <LoaderCircle
          v-if="group.running"
          class="size-3.5 shrink-0 animate-spin text-accent"
          aria-hidden="true"
        />
        <Layers v-else class="size-3.5 shrink-0" aria-hidden="true" />

        <span class="min-w-0 flex-1 break-words font-medium">
          {{ summaryText }}
        </span>

        <span
          v-if="group.configChanged"
          class="shrink-0 rounded-full border border-warning/30 bg-warning-soft px-2 py-0.5 text-[0.6875rem] font-medium text-warning"
        >
          配置已变更
        </span>

        <ChevronRight
          class="codex-process-chevron size-3.5 shrink-0 transition-transform"
          aria-hidden="true"
        />
      </summary>

      <div
        v-if="expanded"
        class="mt-1.5 grid gap-1.5 border-l-2 border-line pl-3"
        aria-label="本轮执行过程详情"
      >
        <div
          v-for="item in group.items"
          :key="item.header.item_id"
          :data-codex-process-item-id="item.header.item_id"
          class="min-w-0"
        >
          <div
            v-if="item.detail.kind === CodexTimelineItemKind.Notice"
            class="rounded-md bg-canvas px-2.5 py-1.5 text-xs leading-5 text-ink-muted [overflow-wrap:anywhere]"
          >
            {{ item.detail.text }}
          </div>
          <CodexTimelineItemBoundary
            v-else
            :item="item"
            @open-context="
              (itemId, kind) => $emit('open-context', itemId, kind)
            "
          />
        </div>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import { ChevronRight, Layers, LoaderCircle } from '@lucide/vue'
import { CodexTimelineItemKind } from '~/types/codex-item'
import type { CodexTimelineDisplayRow } from '~/utils/codex-timeline-groups'

type ProcessGroupRow = Extract<
  CodexTimelineDisplayRow,
  { kind: 'process_group' }
>

const props = defineProps<{
  group: ProcessGroupRow
  historyIncomplete?: boolean
  threadId: string
}>()

defineEmits<{
  'open-context': [itemId: string, kind: CodexTimelineItemKind]
}>()

const uiStore = useCodexUiStore()

const defaultExpanded = computed(
  () => props.group.running && props.group.planCount > 0,
)

const expanded = computed(() =>
  uiStore.itemDisclosureOpen(
    props.threadId,
    props.group.key,
    defaultExpanded.value,
  ),
)

const onToggle = (event: Event): void => {
  const open = (event.target as HTMLDetailsElement).open
  if (open !== expanded.value) {
    uiStore.setItemDisclosureOpen(props.threadId, props.group.key, open)
  }
}

const summaryText = computed(() => {
  const parts: string[] = []
  if (props.group.running) parts.push('执行过程进行中')
  else parts.push('本轮执行过程')

  if (
    (props.historyIncomplete || props.group.incomplete) &&
    (props.group.commandCount || props.group.diffCount)
  )
    parts.push('已加载')
  if (props.group.planCount > 0) parts.push('执行计划')
  if (props.group.commandCount > 0)
    parts.push(`${props.group.commandCount} 条命令`)
  if (props.group.diffCount > 0) parts.push(`${props.group.diffCount} 次变更`)
  if (
    props.group.commandCount === 0 &&
    props.group.diffCount === 0 &&
    props.group.planCount === 0 &&
    props.group.configNoticeText
  ) {
    parts.push(
      props.group.configChanged ? props.group.configNoticeText : '本轮运行配置',
    )
  }
  return parts.join(' · ')
})
</script>
