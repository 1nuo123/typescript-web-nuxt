<template>
  <section
    class="codex-command min-w-0 max-w-full"
    :data-command-id="item.header.item_id"
  >
    <!-- V04: 上下文“输出”页优先展示退出码与输出首行，原命令默认收紧为两行并保留展开偏好 -->
    <div v-if="mode === 'context'" class="codex-terminal mt-0">
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-muted/60 px-3 py-2 text-xs"
      >
        <div class="flex items-center gap-2">
          <span
            class="codex-command-status font-medium"
            :class="
              failed ? 'text-danger' : running ? 'text-accent' : 'text-ink'
            "
          >
            <LoaderCircle
              v-if="running"
              class="size-3.5 animate-spin"
              aria-hidden="true"
            />
            <span
              v-else
              class="size-1.5 rounded-full"
              :class="failed ? 'bg-danger' : 'bg-success'"
              aria-hidden="true"
            />
            {{ statusLabel }}
          </span>
          <span
            v-if="item.detail.exit_code !== null"
            class="codex-exit-code font-mono font-medium"
            :class="failed ? 'text-danger' : 'text-ink'"
            >退出码 {{ item.detail.exit_code }}</span
          >
        </div>

        <div class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            class="codex-terminal-copy min-h-8 px-2"
            :disabled="!item.detail.command"
            @click="copyText(item.detail.command, 'command')"
          >
            <Copy class="mr-1 size-3.5" aria-hidden="true" />
            复制命令
          </button>
          <button
            type="button"
            class="codex-terminal-copy min-h-8 px-2"
            :disabled="!displayOutput"
            @click="copyText(displayOutput, 'output')"
          >
            {{ outputCopyLabel }}
          </button>
        </div>
      </div>

      <!-- 命令正文默认两行，按需展开完整命令 -->
      <div class="border-b border-line px-3 py-2 text-xs">
        <div class="flex items-start justify-between gap-2">
          <code
            class="min-w-0 flex-1 whitespace-pre-wrap break-all font-mono text-[0.75rem] leading-5 text-ink"
            :class="
              contextCommandExpanded
                ? 'max-h-[24dvh] overflow-auto'
                : 'line-clamp-2'
            "
            >{{ item.detail.command || '命令执行' }}</code
          >
          <button
            v-if="item.detail.command"
            type="button"
            class="shrink-0 rounded px-2 py-1 text-xs font-medium text-accent hover:bg-surface-muted"
            :aria-expanded="contextCommandExpanded"
            @click="toggleContextCommandExpanded"
          >
            {{ contextCommandExpanded ? '收起原命令' : '展开原命令' }}
          </button>
        </div>
      </div>

      <!-- 输出区：优先呈现并支持长输出首尾定位 -->
      <div class="relative">
        <div
          v-if="outputScrollable"
          class="flex items-center justify-end gap-1 border-b border-line/60 bg-canvas/80 px-3 py-1 text-[0.6875rem] text-ink-muted"
        >
          <button
            type="button"
            class="rounded px-2 py-0.5 hover:bg-surface-muted hover:text-ink"
            @click="scrollOutputTo('top')"
          >
            跳到开头
          </button>
          <button
            type="button"
            class="rounded px-2 py-0.5 hover:bg-surface-muted hover:text-ink"
            @click="scrollOutputTo('bottom')"
          >
            跳到末尾
          </button>
        </div>
        <pre
          ref="outputPreRef"
          class="m-0 max-h-[48dvh] max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-all px-3.5 py-3 font-mono text-[0.8125rem] leading-[1.3125rem] text-ink"
          tabindex="0"
          aria-label="命令输出"
          >{{ displayOutput || emptyOutputLabel }}</pre
        >
      </div>

      <footer class="codex-terminal-footer">
        <span
          role="status"
          aria-live="polite"
          :class="copyFailed ? 'text-danger' : 'text-success'"
          >{{ copyFeedback }}</span
        >
        <span
          v-if="previewOutput || running"
          class="text-[0.6875rem] text-ink-muted"
        >
          {{ previewOutput ? '当前为预览片段' : '输出仍在生成' }}
        </span>
      </footer>

      <div
        v-if="manualCopyText !== null"
        class="grid gap-1.5 border-t border-line bg-warning-soft/50 p-2.5 text-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="font-medium text-warning">请手动选择下方文本复制</span>
          <button
            type="button"
            class="text-accent hover:underline"
            @click="manualCopyText = null"
          >
            收起
          </button>
        </div>
        <textarea
          readonly
          rows="4"
          :value="manualCopyText"
          class="w-full rounded border border-line bg-surface p-2 font-mono text-xs text-ink select-all"
          aria-label="可手动选择复制的命令或输出"
          @focus="($event.target as HTMLTextAreaElement).select()"
        />
      </div>
    </div>

    <!-- 时间线折叠模式 -->
    <details
      v-else
      :key="item.header.item_id"
      class="codex-process min-w-0 max-w-full"
      :open="expanded"
      @toggle="onToggle"
    >
      <summary class="codex-process-summary min-w-0 max-w-full break-all">
        <TerminalSquare class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 flex-1 truncate font-mono">{{
          shortCommandTitle
        }}</span>
        <span
          class="codex-command-status"
          :class="failed ? 'text-danger' : 'text-ink-muted'"
        >
          <LoaderCircle
            v-if="running"
            class="size-3 animate-spin"
            aria-hidden="true"
          />
          <span
            v-else
            class="size-1.5 rounded-full"
            :class="failed ? 'bg-danger' : 'bg-accent'"
            aria-hidden="true"
          />
          {{ statusLabel }}
        </span>
        <span
          v-if="item.detail.exit_code !== null"
          class="codex-exit-code"
          :class="failed ? 'text-danger' : 'text-ink-muted'"
          >退出码 {{ item.detail.exit_code }}</span
        >
        <ChevronRight
          class="codex-process-chevron size-3.5 shrink-0"
          aria-hidden="true"
        />
      </summary>
      <div class="codex-terminal">
        <header class="codex-terminal-header">
          <code class="min-w-0 flex-1 whitespace-pre-wrap break-all">{{
            item.detail.command || '命令执行'
          }}</code>
          <button
            type="button"
            class="codex-terminal-copy min-h-8 min-w-8"
            :disabled="!item.detail.command"
            aria-label="复制命令"
            title="复制命令"
            @click="copyText(item.detail.command, 'command')"
          >
            <Copy class="size-3.5" aria-hidden="true" />
          </button>
        </header>
        <pre
          class="m-0 max-h-80 max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-all px-4 py-3 font-mono text-[0.8125rem] leading-[1.3125rem] text-ink-muted"
          tabindex="0"
          aria-label="命令输出"
          >{{ displayOutput || emptyOutputLabel }}</pre
        >
        <footer class="codex-terminal-footer">
          <span
            role="status"
            aria-live="polite"
            :class="copyFailed ? 'text-danger' : 'text-success'"
            >{{ copyFeedback }}</span
          >
          <button
            type="button"
            class="codex-terminal-copy min-h-8 px-2"
            :disabled="!displayOutput"
            @click="copyText(displayOutput, 'output')"
          >
            {{ outputCopyLabel }}
          </button>
        </footer>
      </div>
      <div
        v-if="manualCopyText !== null"
        class="mt-1.5 grid gap-1 rounded-md border border-warning/30 bg-warning-soft/50 p-2 text-xs"
      >
        <textarea
          readonly
          aria-label="可手动选择复制的命令或输出"
          rows="3"
          :value="manualCopyText"
          class="w-full rounded border border-line bg-surface p-1.5 font-mono text-xs text-ink select-all"
          @focus="($event.target as HTMLTextAreaElement).select()"
        />
      </div>
      <button
        v-if="showContextLink"
        type="button"
        class="codex-process-context min-h-8 px-2.5"
        @click="$emit('open-context')"
      >
        <PanelRight class="size-3" aria-hidden="true" />在上下文中查看
      </button>
    </details>
  </section>
</template>

<script setup lang="ts">
import {
  ChevronRight,
  Copy,
  LoaderCircle,
  PanelRight,
  TerminalSquare,
} from '@lucide/vue'
import {
  CodexTimelineItemStatus,
  type CodexCommandTimelineItem,
} from '~/types/codex-item'
import {
  buildCodexCommandSummaries,
  copyCodexText,
} from '~/utils/codex-presentation'

const props = withDefaults(
  defineProps<{
    item: CodexCommandTimelineItem
    mode?: 'timeline' | 'context'
    showContextLink?: boolean
    persistExpansion?: boolean
  }>(),
  {
    mode: 'timeline',
    showContextLink: false,
    persistExpansion: false,
  },
)

defineEmits<{ 'open-context': [] }>()

const uiStore = useCodexUiStore()
const localExpanded = ref(false)
const outputPreRef = ref<HTMLElement | null>(null)
const outputScrollable = ref(false)

const contextCommandExpanded = computed(
  () => uiStore.commandTextExpandedInContext,
)
const toggleContextCommandExpanded = (): void => {
  uiStore.setCommandTextExpandedInContext(!uiStore.commandTextExpandedInContext)
}

const shortCommandTitle = computed(
  () =>
    buildCodexCommandSummaries([props.item])[0]?.shortTitle ??
    (props.item.detail.command || '命令执行'),
)

const expanded = computed(() =>
  props.persistExpansion
    ? uiStore.itemDisclosureOpen(
        props.item.header.thread_id,
        props.item.header.item_id,
      )
    : localExpanded.value,
)
const onToggle = (event: Event): void => {
  const open = (event.target as HTMLDetailsElement).open
  if (open === expanded.value) return
  if (props.persistExpansion)
    uiStore.setItemDisclosureOpen(
      props.item.header.thread_id,
      props.item.header.item_id,
      open,
    )
  else localExpanded.value = open
}

const failed = computed(
  () =>
    props.item.header.status === CodexTimelineItemStatus.Failed ||
    (props.item.detail.exit_code !== null && props.item.detail.exit_code !== 0),
)
const running = computed(
  () =>
    !failed.value &&
    props.item.header.status === CodexTimelineItemStatus.Streaming,
)
const statusLabel = computed(() =>
  failed.value ? '执行失败' : running.value ? '执行中' : '执行完成',
)
const displayOutput = computed(() => {
  const content = props.item.detail.content
  if (content?.field !== 'output') return props.item.detail.output
  return content.availability === 'inline'
    ? content.text
    : content.preview || props.item.detail.output
})
const previewOutput = computed(() =>
  Boolean(
    props.item.detail.content &&
    props.item.detail.content.availability !== 'inline',
  ),
)
const emptyOutputLabel = computed(() =>
  previewOutput.value
    ? '暂无输出预览，请通过下方入口读取正文。'
    : running.value
      ? '等待输出…'
      : `${statusLabel.value}，无输出`,
)
const outputCopyLabel = computed(() =>
  previewOutput.value
    ? '复制预览'
    : running.value
      ? '复制当前输出'
      : '复制完整输出',
)

const copyFeedback = ref('')
const copyFailed = ref(false)
const manualCopyText = ref<string | null>(null)
let copyRequest = 0
let copyResetTimer: ReturnType<typeof setTimeout> | null = null

const measureOutputScroll = (): void => {
  const el = outputPreRef.value
  if (!el) {
    outputScrollable.value = false
    return
  }
  outputScrollable.value = el.scrollHeight > el.clientHeight + 1
}

const scrollOutputTo = (target: 'top' | 'bottom'): void => {
  const el = outputPreRef.value
  if (!el) return
  el.scrollTop = target === 'top' ? 0 : el.scrollHeight
}

watch(
  () => props.item.header.item_id,
  () => {
    localExpanded.value = false
    copyRequest += 1
    copyFeedback.value = ''
    copyFailed.value = false
    manualCopyText.value = null
    if (outputPreRef.value) outputPreRef.value.scrollTop = 0
    void nextTick(measureOutputScroll)
  },
  { flush: 'sync' },
)

watch(
  () => [props.item.detail.command, displayOutput.value],
  () => {
    void nextTick(measureOutputScroll)
  },
  { flush: 'post' },
)

let resizeObserver: ResizeObserver | undefined
watch(
  outputPreRef,
  (element) => {
    resizeObserver?.disconnect()
    if (!element) return
    measureOutputScroll()
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(measureOutputScroll)
      resizeObserver.observe(element)
    }
  },
  { flush: 'post' },
)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  copyRequest += 1
  if (copyResetTimer) clearTimeout(copyResetTimer)
})

const copyText = async (
  text: string,
  target: 'command' | 'output',
): Promise<void> => {
  const successText =
    target === 'command' ? '已复制原命令' : `已${outputCopyLabel.value}`
  const request = ++copyRequest
  if (copyResetTimer) clearTimeout(copyResetTimer)
  copyFeedback.value = ''
  copyFailed.value = false
  manualCopyText.value = null
  const result = await copyCodexText(text)
  if (request !== copyRequest) return
  if (result.ok) {
    copyFeedback.value = successText
    copyResetTimer = setTimeout(() => {
      if (request === copyRequest) copyFeedback.value = ''
    }, 2000)
    return
  }
  copyFailed.value = true
  copyFeedback.value = result.reason
  manualCopyText.value = text
}
</script>
