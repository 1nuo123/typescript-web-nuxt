<template>
  <article
    v-if="!isEmptyCodexNotice(item)"
    class="codex-message flex w-full min-w-0 max-w-full gap-3 overflow-hidden px-1 py-2.5 sm:py-3"
    :class="
      item.detail.kind === CodexTimelineItemKind.UserMessage
        ? 'justify-end'
        : ''
    "
  >
    <div
      v-if="
        item.detail.kind !== CodexTimelineItemKind.UserMessage &&
        item.detail.kind !== CodexTimelineItemKind.AgentMessage &&
        item.detail.kind !== CodexTimelineItemKind.Notice &&
        item.detail.kind !== CodexTimelineItemKind.Command &&
        item.detail.kind !== CodexTimelineItemKind.Plan
      "
      class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md border border-line bg-surface text-ink-muted"
      aria-hidden="true"
    >
      <component :is="itemIcon" class="size-3.5" />
    </div>

    <div class="min-w-0 max-w-full overflow-hidden" :class="contentClass">
      <p
        v-if="
          isFailedCodexItem(item) &&
          !isLocalOptimisticUserMessage &&
          !showTurnOutcomeBar
        "
        class="m-0 mb-1 text-xs font-medium text-danger"
        role="status"
      >
        {{ itemLabel }} · 执行失败
      </p>
      <div
        v-if="
          item.detail.kind !== CodexTimelineItemKind.Command &&
          item.detail.kind !== CodexTimelineItemKind.Plan
        "
        class="mb-1.5 flex flex-wrap items-center gap-2 text-xs leading-[1.125rem] font-medium text-ink-muted"
      >
        <span>{{ itemLabel }}</span>
        <span
          v-if="optimisticStatusBadge"
          class="inline-flex items-center gap-1"
          :class="optimisticStatusBadge.toneClass"
          role="status"
          aria-live="polite"
        >
          <LoaderCircle
            v-if="optimisticStatusBadge.spinning"
            class="size-3 animate-spin"
            aria-hidden="true"
          />
          <span>{{ optimisticStatusBadge.label }}</span>
        </span>
        <span
          v-else-if="item.header.status === CodexTimelineItemStatus.Streaming"
          class="inline-flex items-center gap-1 text-accent"
          :aria-label="streamingAriaLabel"
        >
          <span class="size-1.5 animate-pulse rounded-full bg-accent" />
          <span class="text-[0.6875rem] font-normal">{{
            streamingAriaLabel
          }}</span>
        </span>
      </div>

      <div
        v-if="item.detail.kind === 'evicted'"
        class="rounded-lg border border-line bg-surface-muted px-3 py-2.5 text-sm text-ink-muted"
      >
        <p class="m-0">较早内容已从当前页面内存回收。</p>
        <button
          type="button"
          class="mt-2 min-h-8 text-xs font-medium text-accent hover:underline"
          @click="$emit('reload', item.header.item_id)"
        >
          重新加载
        </button>
      </div>

      <div
        v-else-if="
          item.detail.kind === CodexTimelineItemKind.UserMessage ||
          item.detail.kind === CodexTimelineItemKind.AgentMessage
        "
        class="codex-markdown break-words text-[0.9375rem] leading-[1.7] text-ink sm:text-base sm:leading-[1.75]"
      >
        <CodexMarkdown
          :copyable="
            item.detail.kind === CodexTimelineItemKind.AgentMessage &&
            hasInlineAnswer &&
            !showTurnOutcomeBar
          "
          :partial="
            isFailedCodexItem(item) || turnOutcome?.turnStatus === 'active'
          "
          :source="item.detail.text"
          :streaming="item.header.status === CodexTimelineItemStatus.Streaming"
        />

        <!-- S05 & C05: 发送待确认 / 明确失败时的可执行恢复动作 -->
        <div
          v-if="failedClientOperationId"
          class="mt-2.5 flex flex-wrap items-center gap-2 border-t border-line/70 pt-2 text-xs"
        >
          <template v-if="isUnconfirmed">
            <button
              type="button"
              class="inline-flex min-h-8 items-center gap-1 rounded-md border border-line bg-surface px-2.5 font-medium text-ink hover:bg-surface-muted"
              @click="$emit('verify-status', failedClientOperationId)"
            >
              <RefreshCw class="size-3" aria-hidden="true" />
              核对状态
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="inline-flex min-h-8 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-canvas hover:bg-primary-strong"
              @click="$emit('retry', failedClientOperationId)"
            >
              <RefreshCw class="size-3" aria-hidden="true" />
              重试发送
            </button>
            <button
              type="button"
              class="inline-flex min-h-8 items-center gap-1 rounded-md border border-line bg-surface px-2.5 font-medium text-ink hover:bg-surface-muted"
              @click="$emit('reclaim', failedClientOperationId)"
            >
              <CornerUpLeft class="size-3" aria-hidden="true" />
              取回文本
            </button>
          </template>
        </div>

        <!-- S08: 最终回复末尾轻量操作行（仅按已收到的数据展示变更/命令/复制，失败中断单独标明） -->
        <div
          v-if="
            showTurnOutcomeBar &&
            item.detail.kind === CodexTimelineItemKind.AgentMessage
          "
          class="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2.5 text-xs"
        >
          <span
            v-if="
              turnOutcome?.turnStatus === 'failed' ||
              (turnOutcome?.turnStatus !== 'interrupted' &&
                isFailedCodexItem(item))
            "
            class="inline-flex items-center gap-1 rounded-full border border-danger/25 bg-danger-soft px-2 py-0.5 font-medium text-danger"
          >
            <AlertCircle class="size-3" aria-hidden="true" />
            本轮执行失败
          </span>
          <span
            v-else-if="turnOutcome?.turnStatus === 'interrupted'"
            class="inline-flex items-center gap-1 rounded-full border border-warning/25 bg-warning-soft px-2 py-0.5 font-medium text-warning"
          >
            <AlertTriangle class="size-3" aria-hidden="true" />
            本轮已中断
          </span>

          <button
            v-if="
              turnOutcome &&
              turnOutcome.diffCount > 0 &&
              turnOutcome.latestDiffItemId
            "
            type="button"
            class="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink hover:bg-surface-muted"
            @click="
              $emit(
                'open-context',
                turnOutcome.latestDiffItemId,
                CodexTimelineItemKind.Diff,
              )
            "
          >
            <FileDiff class="size-3.5 text-ink-muted" aria-hidden="true" />
            {{
              historyIncomplete || turnOutcome.incomplete
                ? `查看已加载 ${turnOutcome.diffCount} 次变更`
                : `查看 ${turnOutcome.diffCount} 次变更`
            }}
          </button>

          <button
            v-if="
              turnOutcome &&
              turnOutcome.commandCount > 0 &&
              turnOutcome.latestCommandItemId
            "
            type="button"
            class="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink hover:bg-surface-muted"
            @click="
              $emit(
                'open-context',
                turnOutcome.latestCommandItemId,
                CodexTimelineItemKind.Command,
              )
            "
          >
            <TerminalSquare
              class="size-3.5 text-ink-muted"
              aria-hidden="true"
            />
            {{
              historyIncomplete || turnOutcome.incomplete
                ? `已加载 ${turnOutcome.commandCount} 条命令`
                : `${turnOutcome.commandCount} 条命令`
            }}
          </button>

          <CodexMarkdownCopy
            v-if="hasInlineAnswer && item.detail.text"
            :label="
              turnOutcome?.turnStatus === 'failed' ||
              turnOutcome?.turnStatus === 'interrupted' ||
              isFailedCodexItem(item)
                ? '复制已有内容'
                : '复制回答'
            "
            :source="item.detail.text"
          />
        </div>
      </div>

      <div
        v-else-if="item.detail.kind === CodexTimelineItemKind.Notice"
        class="codex-markdown break-words rounded-lg border border-warning/25 bg-warning-soft/50 px-3 py-2 text-sm leading-6 text-ink"
      >
        <p
          v-if="item.detail.label"
          class="m-0 mb-0.5 text-xs font-semibold text-warning"
        >
          {{ item.detail.label }}
        </p>
        <CodexMarkdown
          :source="item.detail.text"
          :streaming="item.header.status === CodexTimelineItemStatus.Streaming"
        />
      </div>

      <div
        v-else-if="item.detail.kind === CodexTimelineItemKind.ContextCompaction"
        class="text-sm text-ink-muted"
      >
        {{ item.detail.label }}
      </div>

      <CodexPlanCard
        v-else-if="item.detail.kind === CodexTimelineItemKind.Plan"
        :item="planItem"
      />

      <CodexCommandOutput
        v-else-if="item.detail.kind === CodexTimelineItemKind.Command"
        :item="commandItem"
        show-context-link
        persist-expansion
        @open-context="
          $emit(
            'open-context',
            item.header.item_id,
            CodexTimelineItemKind.Command,
          )
        "
      />

      <button
        v-else-if="
          item.detail.kind === CodexTimelineItemKind.Diff ||
          item.detail.kind === CodexTimelineItemKind.Approval
        "
        type="button"
        class="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg border border-line bg-surface-muted px-3 text-left text-xs hover:bg-elevated"
        @click="$emit('open-context', item.header.item_id, item.detail.kind)"
      >
        <component
          :is="itemIcon"
          class="size-3.5 shrink-0"
          aria-hidden="true"
        />
        <span class="min-w-0 flex-1 truncate">{{ contextSummary }}</span>
        <ChevronRight
          class="size-3.5 shrink-0 text-ink-muted"
          aria-hidden="true"
        />
      </button>

      <CodexContentBody
        v-if="item.detail.kind !== 'evicted' && item.detail.content"
        :descriptor="item.detail.content"
        :thread-id="item.header.thread_id"
        :item-id="item.header.item_id"
      />
    </div>
  </article>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  ChevronRight,
  CornerUpLeft,
  FileDiff,
  Files,
  Info,
  ListChecks,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  TerminalSquare,
} from '@lucide/vue'
import {
  CodexTimelineItemKind,
  CodexTimelineItemStatus,
  type CodexPlanTimelineItem,
  type CodexCommandTimelineItem,
  type CodexTimelineRenderableItem,
} from '~/types/codex-item'
import type { CodexOptimisticSubmissionPhase } from '~/stores/codex-session'
import {
  isEmptyCodexNotice,
  localCodexOperationId,
  isFailedCodexItem,
  type CodexTurnOutcomeMeta,
} from '~/utils/codex-timeline-groups'
import CodexMarkdown, { CodexMarkdownCopy } from './CodexMarkdown'

const props = withDefaults(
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

const hasInlineAnswer = computed(
  () =>
    props.item.detail.kind === CodexTimelineItemKind.AgentMessage &&
    (!props.item.detail.content ||
      props.item.detail.content.availability === 'inline'),
)

const localOperationId = computed(() => localCodexOperationId(props.item))
const isLocalOptimisticUserMessage = computed(() =>
  Boolean(localOperationId.value),
)

const isUnconfirmed = computed(
  () => props.awaitingConfirmation || props.optimisticPhase === 'unconfirmed',
)

const optimisticStatusBadge = computed<{
  label: string
  toneClass: string
  spinning: boolean
} | null>(() => {
  if (!isLocalOptimisticUserMessage.value) return null
  if (isUnconfirmed.value) {
    return {
      label: '正在核对，请勿重复发送',
      toneClass: 'text-warning',
      spinning: false,
    }
  }
  if (
    props.optimisticPhase === 'failed' ||
    (!props.optimisticPhase &&
      props.item.header.status === CodexTimelineItemStatus.Failed)
  ) {
    return {
      label: '发送失败',
      toneClass: 'text-danger',
      spinning: false,
    }
  }
  if (props.optimisticPhase === 'accepted') {
    return {
      label: '已提交，等待电脑开始',
      toneClass: 'text-accent',
      spinning: true,
    }
  }
  if (
    props.optimisticPhase === 'sending' ||
    props.item.header.status === CodexTimelineItemStatus.Streaming
  ) {
    return {
      label: '发送中',
      toneClass: 'text-accent',
      spinning: true,
    }
  }
  return null
})

const streamingAriaLabel = computed(() => {
  if (props.item.detail.kind === CodexTimelineItemKind.UserMessage) {
    return '发送中'
  }
  if (props.item.detail.kind === CodexTimelineItemKind.Notice) {
    return '状态更新中'
  }
  return '正在生成'
})

const failedClientOperationId = computed(() => {
  if (
    !isLocalOptimisticUserMessage.value ||
    (!isUnconfirmed.value &&
      (props.optimisticPhase
        ? props.optimisticPhase !== 'failed'
        : props.item.header.status !== CodexTimelineItemStatus.Failed))
  ) {
    return null
  }
  return localOperationId.value
})

const showTurnOutcomeBar = computed(
  () =>
    props.item.detail.kind === CodexTimelineItemKind.AgentMessage &&
    props.item.header.status !== CodexTimelineItemStatus.Streaming &&
    Boolean(
      props.turnOutcome &&
      props.turnOutcome.turnStatus !== 'active' &&
      (props.turnOutcome.commandCount ||
        props.turnOutcome.diffCount ||
        props.turnOutcome.turnStatus === 'failed' ||
        props.turnOutcome.turnStatus === 'interrupted' ||
        isFailedCodexItem(props.item) ||
        (hasInlineAnswer.value && props.item.detail.text)),
    ),
)

const contentClass = computed(() => {
  if (props.item.detail.kind === CodexTimelineItemKind.UserMessage) {
    return 'codex-message-user max-w-[88%] rounded-2xl bg-surface-muted px-4 py-3 sm:max-w-[76%]'
  }
  return 'flex-1 px-1 py-0.5'
})

const commandItem = computed(() => props.item as CodexCommandTimelineItem)
const planItem = computed(() => props.item as CodexPlanTimelineItem)

const itemIcon = computed(() => {
  if (props.item.detail.kind === 'evicted') return Info
  const icons = {
    [CodexTimelineItemKind.AgentMessage]: Bot,
    [CodexTimelineItemKind.Plan]: ListChecks,
    [CodexTimelineItemKind.Command]: TerminalSquare,
    [CodexTimelineItemKind.Diff]: FileDiff,
    [CodexTimelineItemKind.Notice]: Info,
    [CodexTimelineItemKind.UserMessage]: Info,
    [CodexTimelineItemKind.Approval]: ShieldCheck,
    [CodexTimelineItemKind.ContextCompaction]: Files,
  }
  return icons[props.item.detail.kind]
})

const itemLabel = computed(() => {
  if (props.item.detail.kind === 'evicted') return '已回收内容'
  const labels: Record<CodexTimelineItemKind, string> = {
    [CodexTimelineItemKind.UserMessage]: '你',
    [CodexTimelineItemKind.AgentMessage]: 'Codex',
    [CodexTimelineItemKind.Plan]: '计划',
    [CodexTimelineItemKind.Command]: '命令',
    [CodexTimelineItemKind.Diff]: '变更',
    [CodexTimelineItemKind.Notice]: '提示',
    [CodexTimelineItemKind.Approval]: '审批',
    [CodexTimelineItemKind.ContextCompaction]: '上下文',
  }
  return labels[props.item.detail.kind]
})

const contextSummary = computed(() => {
  if (props.item.detail.kind === CodexTimelineItemKind.Diff) {
    return `${props.item.detail.diff.files.length} 个文件变更`
  }
  if (props.item.detail.kind === CodexTimelineItemKind.Approval) {
    return props.item.detail.summary || '审批请求'
  }
  return ''
})
</script>
