<template>
  <NuxtErrorBoundary @error="captureError">
    <CodexTimelineItem
      :awaiting-confirmation="awaitingConfirmation"
      :optimistic-phase="optimisticPhase"
      :turn-outcome="turnOutcome"
      :history-incomplete="historyIncomplete"
      :item="item"
      @open-context="(itemId, kind) => $emit('open-context', itemId, kind)"
      @retry="(clientOperationId) => $emit('retry', clientOperationId)"
      @reclaim="(clientOperationId) => $emit('reclaim', clientOperationId)"
      @verify-status="
        (clientOperationId) => $emit('verify-status', clientOperationId)
      "
      @reload="(itemId) => $emit('reload', itemId)"
    />
    <template #error="{ clearError }">
      <article
        class="mx-1 my-2 grid gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-sm"
      >
        <p class="m-0 font-medium text-danger">该条内容暂时无法展示</p>
        <p class="m-0 text-xs text-ink-muted">
          已隔离此条渲染错误，会话其余内容仍可继续使用。
        </p>
        <BaseButton size="sm" variant="secondary" @click="clearError">
          重试此条
        </BaseButton>
      </article>
    </template>
  </NuxtErrorBoundary>
</template>

<script setup lang="ts">
import type {
  CodexTimelineItemKind,
  CodexTimelineRenderableItem,
} from '~/types/codex-item'
import type { CodexOptimisticSubmissionPhase } from '~/stores/codex-session'
import type { CodexTurnOutcomeMeta } from '~/utils/codex-timeline-groups'
import { RuntimeLogSource } from '~/types/app'

withDefaults(
  defineProps<{
    awaitingConfirmation?: boolean
    optimisticPhase?: CodexOptimisticSubmissionPhase | null
    turnOutcome?: CodexTurnOutcomeMeta | null
    historyIncomplete?: boolean
    item: CodexTimelineRenderableItem
  }>(),
  {
    awaitingConfirmation: false,
    optimisticPhase: null,
    turnOutcome: null,
    historyIncomplete: false,
  },
)
defineEmits<{
  'open-context': [itemId: string, kind: CodexTimelineItemKind]
  retry: [clientOperationId: string]
  reclaim: [clientOperationId: string]
  'verify-status': [clientOperationId: string]
  reload: [itemId: string]
}>()
const logger = useClientLogger()

const captureError = (error: unknown): void => {
  logger.capture(error, {
    source: RuntimeLogSource.Vue,
    code: 'codex.timeline.item_render_failed',
  })
}
</script>
