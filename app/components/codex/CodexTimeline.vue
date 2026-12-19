<template>
  <div class="relative flex h-full min-h-0 flex-col">
    <div
      ref="container"
      class="min-h-0 flex-1 max-w-full [overflow-anchor:none] overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain px-1"
      role="region"
      aria-label="会话时间线"
      tabindex="0"
      @scroll="handleScroll"
      @wheel.passive="handleWheel"
      @touchstart.passive="handleTouchStart"
      @touchmove.passive="handleTouchMove"
      @pointerdown.passive="handlePointerDown"
      @pointermove.passive="handlePointerMove"
      @keydown="handleKeydown"
    >
      <div
        v-if="displayRows.length > 0"
        class="codex-reading-column relative w-full min-w-0 overflow-x-hidden"
        :style="{ height: `${totalSize}px` }"
      >
        <div
          v-for="row in virtualRows"
          :key="String(row.key)"
          :ref="(element) => measureRow(element as Element | null)"
          class="absolute top-0 left-0 w-full min-w-0 max-w-full overflow-x-hidden"
          :class="rowSpacingClass(displayRows[row.index])"
          :data-index="row.index"
          :data-codex-item-id="displayRows[row.index]?.itemId"
          :style="{ transform: `translateY(${row.start}px)` }"
        >
          <CodexTurnProcessSummary
            v-if="displayRows[row.index]?.kind === 'process_group'"
            :group="displayRows[row.index] as ProcessGroupRow"
            :thread-id="threadId"
            :history-incomplete="historyIncomplete"
            @open-context="
              (itemId, kind) => $emit('open-context', itemId, kind)
            "
          />
          <CodexTimelineItemBoundary
            v-else-if="displayRows[row.index]?.kind === 'item'"
            :awaiting-confirmation="
              needsConfirmation((displayRows[row.index] as ItemRow).item)
            "
            :optimistic-phase="
              optimisticPhaseForItem((displayRows[row.index] as ItemRow).item)
            "
            :turn-outcome="(displayRows[row.index] as ItemRow).turnOutcome"
            :history-incomplete="historyIncomplete"
            :item="(displayRows[row.index] as ItemRow).item"
            @open-context="
              (itemId, kind) => $emit('open-context', itemId, kind)
            "
            @retry="(clientOperationId) => $emit('retry', clientOperationId)"
            @reclaim="
              (clientOperationId) => $emit('reclaim', clientOperationId)
            "
            @verify-status="
              (clientOperationId) => $emit('verify-status', clientOperationId)
            "
            @reload="(itemId) => $emit('reload', itemId)"
          />
        </div>
      </div>

      <div
        v-if="displayRows.length === 0 && !working && !suppressEmptyPrompt"
        class="codex-reading-column grid min-h-[88%] place-items-center text-center"
      >
        <div class="grid gap-1.5">
          <p class="m-0 text-xl font-semibold tracking-tight text-ink">
            今天想做什么？
          </p>
          <p class="m-0 text-xs text-ink-muted">
            在下方输入需求开始本轮任务，执行目标与权限已就近显示。
          </p>
        </div>
      </div>

      <CodexWorkingIndicator
        v-if="working && !hideInlineWorkingIndicator"
        :label="workingLabel"
      />
      <div ref="bottomSentinel" class="h-px w-full" aria-hidden="true" />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  defaultRangeExtractor,
  observeElementRect,
  useVirtualizer,
  type Range,
  type Virtualizer,
} from '@tanstack/vue-virtual'
import {
  CodexTimelineItemKind,
  CodexTimelineItemStatus,
  type CodexTimelineRenderableItem,
} from '~/types/codex-item'
import type { CodexTurn } from '~/types/codex-turn'
import type { CodexTimelineScrollAnchor } from '~/types/codex-timeline-scroll'
import type { CodexOptimisticSubmissionPhase } from '~/stores/codex-session'
import {
  getCodexTimelineOverscan,
  isCodexTimelineAtBottom,
} from '~/composables/useCodexTimelineScrollController'
import {
  buildCodexTimelineDisplayRows,
  localCodexOperationId,
  type CodexTimelineDisplayRow,
} from '~/utils/codex-timeline-groups'

type ProcessGroupRow = Extract<
  CodexTimelineDisplayRow,
  { kind: 'process_group' }
>
type ItemRow = Extract<CodexTimelineDisplayRow, { kind: 'item' }>

const props = withDefaults(
  defineProps<{
    items: CodexTimelineRenderableItem[]
    turnsById?: Readonly<Record<string, CodexTurn>>
    confirmationRequiredOperationIds?: readonly string[]
    optimisticPhaseByOperationId?: Readonly<
      Record<string, CodexOptimisticSubmissionPhase>
    >
    threadId: string
    working?: boolean
    workingLabel?: string
    hideInlineWorkingIndicator?: boolean
    suppressEmptyPrompt?: boolean
    historyIncomplete?: boolean
  }>(),
  {
    turnsById: () => ({}),
    confirmationRequiredOperationIds: () => [],
    optimisticPhaseByOperationId: () => ({}),
    working: false,
    workingLabel: '正在处理',
    hideInlineWorkingIndicator: false,
    suppressEmptyPrompt: false,
    historyIncomplete: false,
  },
)

const emit = defineEmits<{
  'open-context': [itemId: string, kind: CodexTimelineItemKind]
  retry: [clientOperationId: string]
  reclaim: [clientOperationId: string]
  'verify-status': [clientOperationId: string]
  reload: [itemId: string]
  'follow-state-change': [
    payload: {
      following: boolean
      hasNewContent: boolean
      hasContent: boolean
    },
  ]
}>()

const uiStore = useCodexUiStore()
const experienceFlags = useCodexExperienceFeatureFlags()
const { isMobile } = useBreakpoints()
const performanceDiagnostics = useCodexClientPerformanceDiagnostics()
const useScrollControllerV2 = computed(() =>
  experienceFlags.isEnabled('codex_scroll_controller_v2'),
)
const viewportHeight = ref(0)
const hasNewContentSinceDetached = ref(false)

const displayRows = computed<CodexTimelineDisplayRow[]>(() =>
  buildCodexTimelineDisplayRows(props.items, props.turnsById),
)

const rowSpacingClass = (row?: CodexTimelineDisplayRow): string => {
  if (!row) return 'pb-2'
  return row.kind === 'process_group' ? 'pb-1.5' : 'pb-4 sm:pb-5'
}

const needsConfirmation = (item: CodexTimelineRenderableItem): boolean => {
  const id = localCodexOperationId(item)
  return id !== null && props.confirmationRequiredOperationIds.includes(id)
}

const optimisticPhaseForItem = (
  item: CodexTimelineRenderableItem,
): CodexOptimisticSubmissionPhase | null => {
  const id = localCodexOperationId(item)
  return id ? (props.optimisticPhaseByOperationId[id] ?? null) : null
}

const initialFollowing =
  uiStore.timelineFollowByThreadId[props.threadId] ?? true
const initialOffset = initialFollowing
  ? 0
  : (uiStore.timelineScrollTopByThreadId[props.threadId] ?? 0)
const savedAnchor = initialFollowing
  ? null
  : (uiStore.timelineAnchorByThreadId[props.threadId] ?? null)
const restoring = shallowRef<CodexTimelineScrollAnchor | null>(savedAnchor)
const threadIdAtMount = props.threadId

const {
  attach,
  bottomSentinel,
  captureAnchor,
  container,
  dispose,
  isFollowing,
  onCommit,
  onKeydown,
  onPointerDown,
  onPointerMove,
  onScroll,
  onTouchMove,
  onTouchStart,
  onWheel,
  restoreAnchor,
  restoreReadingAnchor: restoreControllerReadingAnchor,
  scrollToLatest,
} = useCodexTimelineScrollController({
  initialFollowing,
  initialAnchor: savedAnchor,
  persistPosition: (following, scrollTop, anchor) =>
    uiStore.setTimelinePosition(threadIdAtMount, following, scrollTop, anchor),
  recordPerformance: (measurement) =>
    performanceDiagnostics.record(measurement),
})

const legacyFollowing = ref(initialFollowing)

/** 旧路径与新控制器共用贴底判定，不启用新路径的观察器。 */
const updateLegacyFollowing = (): void => {
  const element = container.value
  if (!element) return
  legacyFollowing.value = isCodexTimelineAtBottom(element)
  const anchor = legacyFollowing.value ? null : captureAnchor()
  uiStore.setTimelinePosition(
    props.threadId,
    legacyFollowing.value,
    element.scrollTop,
    anchor,
  )
}

const scrollLegacyToLatest = (): void => {
  legacyFollowing.value = true
  hasNewContentSinceDetached.value = false
  const element = container.value
  if (!element) return
  element.scrollTop = element.scrollHeight
  uiStore.setTimelinePosition(props.threadId, true, element.scrollTop, null)
}

const effectiveFollowing = computed(() =>
  useScrollControllerV2.value ? isFollowing.value : legacyFollowing.value,
)

const handleScroll = (): void => {
  if (restoring.value) return
  // 等虚拟窗口根据 scrollTop 更新后再读取首个可见项。
  void nextTick(() => {
    if (!container.value || restoring.value) return
    if (useScrollControllerV2.value) onScroll()
    else updateLegacyFollowing()
  })
}
const handleWheel = (event: WheelEvent): void => {
  if (useScrollControllerV2.value) onWheel(event)
}
const handleTouchStart = (event: TouchEvent): void => {
  if (useScrollControllerV2.value) onTouchStart(event)
}
const handleTouchMove = (event: TouchEvent): void => {
  if (useScrollControllerV2.value) onTouchMove(event)
}
const handlePointerDown = (event: PointerEvent): void => {
  if (useScrollControllerV2.value) onPointerDown(event)
}
const handlePointerMove = (event: PointerEvent): void => {
  if (useScrollControllerV2.value) onPointerMove(event)
}
const handleKeydown = (event: KeyboardEvent): void => {
  if (useScrollControllerV2.value) onKeydown(event)
}
const handleScrollToLatest = (): void => {
  restoring.value = null
  hasNewContentSinceDetached.value = false
  if (useScrollControllerV2.value) scrollToLatest()
  else scrollLegacyToLatest()
}

const commitLayout = (): void => {
  if (restoring.value || !container.value) return
  if (useScrollControllerV2.value) onCommit()
  else if (legacyFollowing.value) scrollLegacyToLatest()
  else restoreAnchor()
}

// 复用虚拟列表的尺寸观察，两种滚动路径都要在宽度改变后清除旧行高。
let lastWidth = 0
const observeViewport = (
  instance: Virtualizer<HTMLElement, Element>,
  notify: (rect: { width: number; height: number }) => void,
) =>
  observeElementRect(instance, (rect) => {
    const resized = rect.width > 0 && lastWidth > 0 && rect.width !== lastWidth
    if (rect.width > 0) lastWidth = rect.width
    viewportHeight.value = rect.height
    const previous =
      resized && !effectiveFollowing.value
        ? (restoring.value ??
          uiStore.timelineAnchorByThreadId[threadIdAtMount] ??
          captureAnchor())
        : null
    notify(rect)
    if (resized) instance.measure()
    if (previous) void restoreReadingAnchor(previous)
    else void nextTick(commitLayout)
  })

const findRowIndex = (itemId: string) =>
  displayRows.value.findIndex(
    (row) => row.itemId === itemId || row.containedItemIds.includes(itemId),
  )

const virtualizerOptions = computed(() => {
  const pinned = restoring.value ? findRowIndex(restoring.value.itemId) : -1
  return {
    observeElementRect: observeViewport,
    rangeExtractor: (range: Range) => {
      const visible = defaultRangeExtractor(range)
      if (pinned < 0 || visible.includes(pinned)) return visible
      return [...visible, pinned].sort((a, b) => a - b)
    },
    count: displayRows.value.length,
    initialOffset,
    getScrollElement: () => container.value,
    estimateSize: () => 112,
    getItemKey: (index: number) => displayRows.value[index]?.key ?? index,
    overscan: getCodexTimelineOverscan(viewportHeight.value, isMobile.value),
  }
})
const virtualizer = useVirtualizer<HTMLElement, Element>(virtualizerOptions)
const virtualRows = computed(() => virtualizer.value.getVirtualItems())
const totalSize = computed(() => virtualizer.value.getTotalSize())

const measureRow = (element: Element | null): void => {
  virtualizer.value.measureElement(element)
}

// 只有新增的助手正文或同一条流式回答继续增长才属于新回复。
watch(
  () => props.items,
  (items, previous) => {
    if (restoring.value && !previous.length && items.length) {
      void restoreReadingAnchor(restoring.value)
      return
    }
    if (effectiveFollowing.value || !previous.length) return
    // 向前翻页时原行可能已离开虚拟窗口，先保留旧视口的锚点。
    const firstId = previous[0]!.header.item_id
    if (
      items[0]?.header.item_id !== firstId &&
      items.some((item) => item.header.item_id === firstId)
    ) {
      const previousAnchor = restoring.value ?? captureAnchor()
      if (previousAnchor) void restoreReadingAnchor(previousAnchor)
    }
    const tail = previous.at(-1)!.header.item_id
    const boundary = items.findIndex((item) => item.header.item_id === tail)
    if (boundary < 0) return
    for (let index = items.length - 1; index >= 0; index--) {
      const item = items[index]!
      if (item.detail.kind !== CodexTimelineItemKind.AgentMessage) continue
      if (!item.detail.text && !item.detail.content) continue
      const old = previous.find(
        (entry) => entry.header.item_id === item.header.item_id,
      )
      if (
        (!old && index > boundary) ||
        (old?.detail.kind === CodexTimelineItemKind.AgentMessage &&
          old.header.status === CodexTimelineItemStatus.Streaming &&
          item.detail.text.length > old.detail.text.length)
      ) {
        hasNewContentSinceDetached.value = true
      }
      break
    }
  },
)

watch([() => props.items, () => props.working, totalSize], commitLayout, {
  flush: 'post',
})

watch(
  [
    effectiveFollowing,
    hasNewContentSinceDetached,
    () => displayRows.value.length,
    () => props.working,
  ],
  ([following, hasNewContent, count, working]) => {
    if (following) hasNewContentSinceDetached.value = false
    emit('follow-state-change', {
      following,
      hasNewContent: !following && hasNewContent,
      hasContent: count > 0 || working,
    })
  },
  { immediate: true },
)

onMounted(async () => {
  const alreadyEnabled = useScrollControllerV2.value
  if (savedAnchor) await restoreReadingAnchor(savedAnchor)
  else commitLayout()
  await experienceFlags.load()
  if (useScrollControllerV2.value && container.value && bottomSentinel.value) {
    attach(
      container.value,
      bottomSentinel.value,
      alreadyEnabled ? isFollowing.value : legacyFollowing.value,
    )
    commitLayout()
  }
})

onBeforeUnmount(() => {
  const element = container.value
  if (element) {
    const following = effectiveFollowing.value
    const anchor = following ? null : (restoring.value ?? captureAnchor())
    uiStore.setTimelinePosition(
      threadIdAtMount,
      following,
      element.scrollTop,
      anchor,
    )
  }
  restoring.value = null
  dispose()
})

/** 返回当前虚拟窗口所有可见条目 ID（含过程分组内条目），防止内存回收误伤。 */
const visibleItemIds = (): string[] =>
  virtualRows.value.flatMap((row) => {
    const displayRow = displayRows.value[row.index]
    return displayRow ? displayRow.containedItemIds : []
  })

/** 临时保留锚点行，使其在偏移修正之前已挂载、完成测量。 */
const restoreReadingAnchor = async (
  anchor: CodexTimelineScrollAnchor,
): Promise<void> => {
  const index = findRowIndex(anchor.itemId)
  if (index < 0) {
    restoring.value = !displayRows.value.length ? anchor : null
    return
  }
  const row = displayRows.value[index]!
  const target =
    row.itemId === anchor.itemId
      ? { ...anchor }
      : { ...anchor, itemId: row.itemId }
  restoring.value = target
  legacyFollowing.value = false
  await nextTick()
  if (!container.value || restoring.value !== target) return
  restoreControllerReadingAnchor(target)
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  if (!container.value || restoring.value !== target) return
  restoreControllerReadingAnchor(target)
  restoring.value = null
  commitLayout()
}

/** 父级布局变动时仅委托本控制器恢复阅读锚点，避免新增第二条滚动写入路径。 */
defineExpose({
  captureAnchor,
  onCommit: commitLayout,
  resumeFollowing: handleScrollToLatest,
  restoreReadingAnchor,
  visibleItemIds,
})
</script>
