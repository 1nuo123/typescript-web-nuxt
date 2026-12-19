<template>
  <section ref="rootRef" class="grid min-w-0 gap-2.5" aria-label="文件变更详情">
    <div
      v-if="!file.binary && !file.large && totalLineCount > 0"
      ref="toolbarRef"
      class="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-surface py-1"
    >
      <span class="font-mono text-xs tabular-nums text-ink-muted">
        <span class="text-success">+{{ stats.additions }}</span>
        /
        <span class="text-danger">-{{ stats.deletions }}</span>
        <span v-if="truncated || file.truncated" class="ml-1.5 text-warning">
          仅当前片段
        </span>
      </span>

      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-medium transition-colors hover:bg-surface-muted"
          :class="
            uiStore.diffSoftWrap
              ? 'border-accent/40 bg-accent-soft text-accent'
              : 'bg-surface text-ink-muted'
          "
          :aria-pressed="uiStore.diffSoftWrap"
          @click="toggleWrap"
        >
          <WrapText class="size-3.5" aria-hidden="true" />
          <span>{{ uiStore.diffSoftWrap ? '已换行' : '原样滚动' }}</span>
        </button>

        <div
          class="inline-flex rounded-lg border border-line p-0.5"
          role="group"
          aria-label="Diff 布局"
        >
          <button
            v-for="mode in modes"
            :key="mode.value"
            type="button"
            :aria-pressed="viewMode === mode.value"
            class="min-h-8 rounded-md px-2.5 text-xs font-medium transition-colors"
            :class="
              viewMode === mode.value
                ? 'bg-surface-muted text-ink'
                : 'text-ink-muted hover:text-ink'
            "
            @click="switchViewMode(mode.value)"
          >
            {{ mode.label }}
          </button>
        </div>
      </div>
    </div>

    <div
      ref="diffScrollRef"
      class="min-w-0 overflow-x-auto overscroll-x-contain rounded-lg border border-line bg-surface"
    >
      <p v-if="file.binary" class="m-0 p-4 text-sm text-ink-muted">
        二进制文件，无法在线预览。
      </p>
      <p v-else-if="file.large" class="m-0 p-4 text-sm text-ink-muted">
        文件变更过大，已限制在线预览。
      </p>
      <p
        v-else-if="totalLineCount === 0"
        class="m-0 p-4 text-xs leading-relaxed text-ink-muted"
      >
        当前文件仅记录变更元数据，暂无可展示的差异行；若上方有完整正文入口可展开读取。
      </p>

      <!-- V02 & V08: 移除固定 38rem 宽度限制；按最大行号动态紧凑列宽；分栏相邻删增配对 -->
      <div
        v-else
        class="font-mono text-[0.8125rem] leading-[1.3125rem]"
        :class="
          viewMode === DiffViewMode.Split
            ? uiStore.diffSoftWrap
              ? 'min-w-[32rem]'
              : 'w-max min-w-[max(100%,32rem)]'
            : uiStore.diffSoftWrap
              ? 'w-full min-w-0'
              : 'w-max min-w-full'
        "
      >
        <div
          v-for="(hunk, hunkIndex) in visibleHunks"
          :key="`${hunk.header}-${hunkIndex}`"
          :data-codex-hunk-index="hunkIndex"
        >
          <p
            class="m-0 break-all border-b border-line bg-surface-muted px-3 py-1 text-xs text-accent"
          >
            {{ hunk.header }}
          </p>

          <template v-if="viewMode === DiffViewMode.Unified">
            <div
              v-for="(line, lineIndex) in hunk.lines"
              :key="`${hunk.header}-${lineIndex}`"
              class="grid min-w-0"
              :style="unifiedGridStyle"
              :class="lineClass[line.kind]"
            >
              <span
                v-if="!isUltraCompact"
                class="select-none border-r border-line px-1.5 py-0.5 text-right text-[0.6875rem] tabular-nums text-ink-muted"
                >{{ line.old_line_number ?? '' }}</span
              >
              <span
                class="select-none border-r border-line px-1.5 py-0.5 text-right text-[0.6875rem] tabular-nums text-ink-muted"
                >{{
                  isUltraCompact
                    ? (line.new_line_number ?? line.old_line_number ?? '')
                    : (line.new_line_number ?? '')
                }}</span
              >
              <span
                class="min-w-0 px-2.5 py-0.5"
                :class="
                  uiStore.diffSoftWrap
                    ? 'whitespace-pre-wrap break-words'
                    : 'whitespace-pre'
                "
                ><span class="select-none opacity-80">{{
                  prefix(line.kind)
                }}</span
                >{{ line.content }}</span
              >
            </div>
          </template>

          <!-- V08: 分栏按 hunk 内相邻删增配对显示，保留原行号与顺序 -->
          <template v-else>
            <div
              v-for="(pair, pairIndex) in pairCodexDiffHunkLines(hunk.lines)"
              :key="`${hunk.header}-pair-${pairIndex}`"
              class="grid border-b border-line/40 last:border-b-0"
              :class="
                uiStore.diffSoftWrap
                  ? 'grid-cols-2'
                  : 'grid-cols-[repeat(2,minmax(max-content,1fr))]'
              "
            >
              <div
                class="grid min-w-0 border-r border-line"
                :style="splitSideGridStyle"
                :class="pair.left ? lineClass[pair.left.kind] : 'bg-canvas/50'"
              >
                <span
                  class="select-none border-r border-line/70 px-1.5 py-0.5 text-right text-[0.6875rem] tabular-nums text-ink-muted"
                  >{{ pair.left?.old_line_number ?? '' }}</span
                >
                <span
                  class="min-w-0 px-2 py-0.5"
                  :class="
                    uiStore.diffSoftWrap
                      ? 'whitespace-pre-wrap break-words'
                      : 'whitespace-pre'
                  "
                  >{{
                    pair.left
                      ? `${prefix(pair.left.kind)}${pair.left.content}`
                      : ''
                  }}</span
                >
              </div>
              <div
                class="grid min-w-0"
                :style="splitSideGridStyle"
                :class="
                  pair.right ? lineClass[pair.right.kind] : 'bg-canvas/50'
                "
              >
                <span
                  class="select-none border-r border-line/70 px-1.5 py-0.5 text-right text-[0.6875rem] tabular-nums text-ink-muted"
                  >{{ pair.right?.new_line_number ?? '' }}</span
                >
                <span
                  class="min-w-0 px-2 py-0.5"
                  :class="
                    uiStore.diffSoftWrap
                      ? 'whitespace-pre-wrap break-words'
                      : 'whitespace-pre'
                  "
                  >{{
                    pair.right
                      ? `${prefix(pair.right.kind)}${pair.right.content}`
                      : ''
                  }}</span
                >
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <BaseButton
      v-if="!file.binary && !file.large && hiddenLineCount > 0"
      size="sm"
      variant="secondary"
      class="justify-self-start"
      @click="visibleLineLimit += DIFF_LINE_CHUNK_SIZE"
    >
      再加载 {{ Math.min(hiddenLineCount, DIFF_LINE_CHUNK_SIZE) }} 行
    </BaseButton>
    <p v-if="truncated || file.truncated" class="m-0 text-xs text-ink-muted">
      当前展示为截断片段，完整内容请在本机 Codex 中查看。
    </p>
  </section>
</template>

<script setup lang="ts">
import { WrapText } from '@lucide/vue'
import { CodexDiffLineKind, type CodexDiffFile } from '~/types/codex-item'
import {
  computeCodexDiffFileStats,
  pairCodexDiffHunkLines,
} from '~/utils/codex-presentation'

enum DiffViewMode {
  Unified = 'unified',
  Split = 'split',
}

/** V02 & V08: 按容器宽度自适应选择紧凑统一视图或分栏视图，支持软换行与配对分栏。 */
const props = withDefaults(
  defineProps<{
    file: CodexDiffFile
    truncated?: boolean
  }>(),
  { truncated: false },
)

const uiStore = useCodexUiStore()
const rootRef = ref<HTMLElement | null>(null)
const toolbarRef = ref<HTMLElement | null>(null)
const diffScrollRef = ref<HTMLElement | null>(null)
const containerWidth = ref(0)
const userSelectedMode = ref<DiffViewMode | null>(null)

// 分栏由读者主动选择。紧凑模式取实际代码区宽度，桌面侧栏同样适用。
const viewMode = computed(() => userSelectedMode.value ?? DiffViewMode.Unified)
const compact = computed(() => containerWidth.value < 640)
const isUltraCompact = computed(() => containerWidth.value < 380)

const DIFF_LINE_CHUNK_SIZE = 800
const visibleLineLimit = ref(DIFF_LINE_CHUNK_SIZE)
const modes = [
  { value: DiffViewMode.Unified, label: '统一' },
  { value: DiffViewMode.Split, label: '分栏' },
]

const stats = computed(() =>
  computeCodexDiffFileStats(props.file, props.truncated),
)

const totalLineCount = computed(() =>
  props.file.hunks.reduce((total, hunk) => total + hunk.lines.length, 0),
)
const hiddenLineCount = computed(() =>
  Math.max(totalLineCount.value - visibleLineLimit.value, 0),
)
const visibleHunks = computed(() => {
  let remaining = visibleLineLimit.value
  return props.file.hunks.flatMap((hunk) => {
    if (remaining <= 0) return []
    const lines = hunk.lines.slice(0, remaining)
    remaining -= lines.length
    return [{ ...hunk, lines }]
  })
})

const maxLineDigits = computed(() => {
  let maxNumber = 99
  for (const hunk of props.file.hunks) {
    for (const line of hunk.lines) {
      if (line.old_line_number && line.old_line_number > maxNumber) {
        maxNumber = line.old_line_number
      }
      if (line.new_line_number && line.new_line_number > maxNumber) {
        maxNumber = line.new_line_number
      }
    }
  }
  return String(maxNumber).length
})

const gutterWidthCss = computed(
  () =>
    `calc(${maxLineDigits.value}ch + ${compact.value ? '0.875rem' : '1.125rem'})`,
)

const unifiedGridStyle = computed(() =>
  isUltraCompact.value
    ? { gridTemplateColumns: `${gutterWidthCss.value} minmax(0, 1fr)` }
    : {
        gridTemplateColumns: `${gutterWidthCss.value} ${gutterWidthCss.value} minmax(0, 1fr)`,
      },
)

const splitSideGridStyle = computed(() => ({
  gridTemplateColumns: `${gutterWidthCss.value} minmax(0, 1fr)`,
}))

const lineClass: Record<CodexDiffLineKind, string> = {
  [CodexDiffLineKind.Context]: 'text-ink-muted',
  [CodexDiffLineKind.Addition]: 'bg-success-soft/75 text-success',
  [CodexDiffLineKind.Deletion]: 'bg-danger-soft/75 text-danger',
}

const prefix = (kind: CodexDiffLineKind): string =>
  kind === CodexDiffLineKind.Addition
    ? '+ '
    : kind === CodexDiffLineKind.Deletion
      ? '- '
      : '  '

const updateLayout = async (change: () => void): Promise<void> => {
  const root = rootRef.value
  const panel = root?.closest<HTMLElement>('[role="tabpanel"]')
  const toolbar = toolbarRef.value
  const scroll = diffScrollRef.value
  const top = toolbar?.getBoundingClientRect().bottom ?? 0
  const hunks = root?.querySelectorAll<HTMLElement>('[data-codex-hunk-index]')
  const anchor =
    hunks &&
    Array.from(hunks).find((hunk) => hunk.getBoundingClientRect().bottom > top)
  const previousOffset = anchor ? anchor.getBoundingClientRect().top - top : 0
  change()
  await nextTick()
  if (scroll) scroll.scrollLeft = 0
  if (!anchor?.isConnected || !panel || !toolbar) return
  const rect = anchor.getBoundingClientRect()
  const offset = Math.max(previousOffset, Math.min(0, 28 - rect.height))
  panel.scrollTop += rect.top - toolbar.getBoundingClientRect().bottom - offset
}

const toggleWrap = () =>
  updateLayout(() => uiStore.setDiffSoftWrap(!uiStore.diffSoftWrap))

const switchViewMode = (nextMode: DiffViewMode): void => {
  if (viewMode.value === nextMode) return
  void updateLayout(() => {
    userSelectedMode.value = nextMode
  })
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (rootRef.value) {
    containerWidth.value = rootRef.value.clientWidth
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const nextWidth = entries[0]?.contentRect.width
        if (typeof nextWidth === 'number' && nextWidth > 0) {
          containerWidth.value = nextWidth
        }
      })
      resizeObserver.observe(rootRef.value)
    }
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
})

watch(
  () => props.file.path,
  () => {
    visibleLineLimit.value = DIFF_LINE_CHUNK_SIZE
  },
)
</script>
