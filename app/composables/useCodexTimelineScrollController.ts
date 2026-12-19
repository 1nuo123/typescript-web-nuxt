import { computed, onScopeDispose, readonly, ref } from 'vue'
import {
  CodexTimelineScrollState,
  type CodexTimelineScrollAnchor,
} from '../types/codex-timeline-scroll'
import {
  ClientPerformanceMetric,
  ClientPerformanceObservation,
  type ClientPerformanceDiagnosticMeasurement,
} from '../types/app'

const FOLLOWING_BOTTOM_TOLERANCE_PX = 8
const TIMELINE_ESTIMATED_ROW_HEIGHT_PX = 112
const ITEM_SELECTOR = '[data-codex-item-id]'
const BLOCK_SELECTOR = '.codex-markdown > *, [data-codex-process-item-id]'

export const isCodexTimelineAtBottom = (element: HTMLElement): boolean =>
  element.scrollHeight - element.scrollTop - element.clientHeight <=
  FOLLOWING_BOTTOM_TOLERANCE_PX

export const isUpwardTimelineKey = (key: string): boolean =>
  ['ArrowUp', 'PageUp', 'Home'].includes(key)

export const isUpwardTimelineWheel = (deltaY: number): boolean => deltaY < 0

/** 根据实际可视高度计算虚拟列表预读项数，移动端预读一个视口，桌面端预读两个视口。 */
export const getCodexTimelineOverscan = (
  viewportHeight: number,
  isMobile: boolean,
): number => {
  const viewportItemCount = Math.max(
    1,
    Math.ceil(Math.max(viewportHeight, 1) / TIMELINE_ESTIMATED_ROW_HEIGHT_PX),
  )
  return viewportItemCount * (isMobile ? 1 : 2)
}

/** 减少动态效果时必须使用瞬时定位，避免“跳到最新”产生不必要的视觉运动。 */
export const shouldUseSmoothTimelineScroll = (
  distance: number,
  viewportHeight: number,
  prefersReducedMotion: boolean,
): boolean => !prefersReducedMotion && distance <= viewportHeight * 1.5

interface CodexTimelineScrollControllerOptions {
  initialFollowing: boolean
  initialAnchor?: CodexTimelineScrollAnchor | null
  persistPosition: (
    following: boolean,
    scrollTop: number,
    anchor?: CodexTimelineScrollAnchor | null,
  ) => void
  recordPerformance?: (
    measurement: ClientPerformanceDiagnosticMeasurement,
  ) => void
}

/**
 * 管理时间线的跟随、脱离和锚点恢复。所有测量写入同一个 RAF，避免
 * ResizeObserver、虚拟列表与用户滚动同时竞争 scrollTop。
 */
export const useCodexTimelineScrollController = (
  options: CodexTimelineScrollControllerOptions,
) => {
  const state = ref(
    options.initialFollowing
      ? CodexTimelineScrollState.Following
      : CodexTimelineScrollState.Detached,
  )
  const container = ref<HTMLElement | null>(null)
  const bottomSentinel = ref<HTMLElement | null>(null)
  let intersectionObserver: IntersectionObserver | null = null
  let animationFrame: number | null = null
  let touchStartX: number | null = null
  let touchStartY: number | null = null
  let pointerStartY: number | null = null
  let anchor: CodexTimelineScrollAnchor | null = options.initialAnchor ?? null

  const isFollowing = computed(
    () => state.value === CodexTimelineScrollState.Following,
  )

  const recordPerformance = (
    metric: ClientPerformanceMetric,
    observation: ClientPerformanceObservation,
    value: number,
  ): void => options.recordPerformance?.({ metric, observation, value })

  const persist = (): void => {
    const element = container.value
    if (element) {
      options.persistPosition(
        isFollowing.value,
        element.scrollTop,
        isFollowing.value ? null : anchor,
      )
    }
  }

  const detach = (): void => {
    const element = container.value
    if (!isFollowing.value || !element || element.scrollTop <= 0) return
    captureAnchor()
    state.value = CodexTimelineScrollState.Detached
    recordPerformance(
      ClientPerformanceMetric.ScrollStateTransition,
      ClientPerformanceObservation.FollowingToDetached,
      1,
    )
    persist()
  }

  const follow = (): void => {
    const previousState = state.value
    state.value = CodexTimelineScrollState.Following
    anchor = null
    if (previousState === CodexTimelineScrollState.Detached) {
      recordPerformance(
        ClientPerformanceMetric.ScrollStateTransition,
        ClientPerformanceObservation.DetachedToFollowing,
        1,
      )
    }
    if (previousState === CodexTimelineScrollState.Restoring) {
      recordPerformance(
        ClientPerformanceMetric.ScrollStateTransition,
        ClientPerformanceObservation.RestoringToFollowing,
        1,
      )
    }
    persist()
  }

  const findAnchor = (): CodexTimelineScrollAnchor | null => {
    const element = container.value
    if (!element) return null
    const viewport = element.getBoundingClientRect()
    const items = element.querySelectorAll<HTMLElement>(ITEM_SELECTOR)
    for (const item of items) {
      const rect = item.getBoundingClientRect()
      if (rect.bottom <= viewport.top || rect.top >= viewport.bottom) continue
      const itemId = item.dataset.codexItemId
      if (!itemId) continue
      const result: CodexTimelineScrollAnchor = {
        itemId,
        offset: rect.top - viewport.top,
      }
      // 长回复换行后同一像素可能已经是另一段，以视口上沿的正文块作二次定位。
      if (rect.top < viewport.top) {
        const blocks = item.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)
        for (let index = 0; index < blocks.length; index++) {
          const block = blocks[index]!.getBoundingClientRect()
          if (block.bottom <= viewport.top) continue
          if (block.top < viewport.bottom) {
            result.blockIndex = index
            result.blockOffset = block.top - viewport.top
          }
          break
        }
      }
      return result
    }
    return null
  }

  const captureAnchor = (): CodexTimelineScrollAnchor | null => {
    anchor = findAnchor() ?? anchor
    return anchor
  }

  const restoreAnchor = (): void => {
    const element = container.value
    if (!element || !anchor) return
    const escapedItemId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(anchor.itemId)
        : anchor.itemId.replaceAll('"', '\\"')
    const item = element.querySelector<HTMLElement>(
      `[data-codex-item-id="${escapedItemId}"]`,
    )
    if (!item) return
    const block =
      anchor.blockIndex !== undefined
        ? item.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)[anchor.blockIndex]
        : undefined
    const rect = (block ?? item).getBoundingClientRect()
    const offset = block ? (anchor.blockOffset ?? 0) : anchor.offset
    const delta =
      rect.top -
      element.getBoundingClientRect().top -
      Math.max(1 - rect.height, offset)
    if (Math.abs(delta) > 0.5) {
      element.scrollTop += delta
      recordPerformance(
        ClientPerformanceMetric.ScrollAnchorCorrectionPixels,
        ClientPerformanceObservation.AnchorCorrected,
        Math.abs(delta),
      )
    }
  }

  /**
   * 从跨页面返回时恢复用户显式阅读位置。该路径必须转为 detached，
   * 否则下一次测量会把用户重新推到最新消息。
   */
  const restoreReadingAnchor = (
    nextAnchor: CodexTimelineScrollAnchor,
  ): void => {
    anchor = nextAnchor
    state.value = CodexTimelineScrollState.Restoring
    restoreAnchor()
    state.value = CodexTimelineScrollState.Detached
    persist()
  }

  const scrollToLatest = (): void => {
    const element = container.value
    if (!element) return
    follow()
    const distance = Math.abs(
      element.scrollHeight - element.clientHeight - element.scrollTop,
    )
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollTo({
      top: element.scrollHeight,
      behavior: shouldUseSmoothTimelineScroll(
        distance,
        element.clientHeight,
        prefersReducedMotion,
      )
        ? 'smooth'
        : 'auto',
    })
    persist()
  }

  const flushCommit = (): void => {
    animationFrame = null
    const element = container.value
    if (!element) return
    if (isFollowing.value) {
      element.scrollTop = Math.max(
        0,
        element.scrollHeight - element.clientHeight,
      )
    } else {
      state.value = CodexTimelineScrollState.Restoring
      restoreAnchor()
      state.value = CodexTimelineScrollState.Detached
    }
    persist()
  }

  const onCommit = (): void => {
    if (animationFrame !== null) return
    animationFrame = requestAnimationFrame(flushCommit)
  }

  const onScroll = (): void => {
    const element = container.value
    if (element && !isFollowing.value) {
      if (isCodexTimelineAtBottom(element)) return follow()
      captureAnchor()
    }
    persist()
  }

  const isNestedScroll = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false
    const nested = target.closest<HTMLElement>('textarea, pre, [tabindex="0"]')
    return Boolean(nested && nested !== container.value && nested.scrollTop > 0)
  }

  const onWheel = (event: WheelEvent): void => {
    if (
      !event.ctrlKey &&
      Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
      isUpwardTimelineWheel(event.deltaY) &&
      !isNestedScroll(event.target)
    )
      detach()
  }

  const onTouchStart = (event: TouchEvent): void => {
    const touch = event.touches.length === 1 ? event.touches.item(0) : null
    touchStartX = touch?.clientX ?? null
    touchStartY = touch?.clientY ?? null
  }

  const onTouchMove = (event: TouchEvent): void => {
    const touch = event.touches.length === 1 ? event.touches.item(0) : null
    const currentY = touch?.clientY
    // 手指向下拖动，内容才会向较早的消息滚动。
    if (
      touchStartY !== null &&
      currentY !== undefined &&
      touchStartX !== null &&
      touch &&
      currentY - touchStartY > Math.abs(touch.clientX - touchStartX) &&
      !isNestedScroll(event.target)
    )
      detach()
    touchStartX = touch?.clientX ?? null
    touchStartY = currentY ?? null
  }

  const onPointerDown = (event: PointerEvent): void => {
    pointerStartY = event.pointerType === 'touch' ? null : event.clientY
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (event.buttons === 0 || pointerStartY === null) {
      pointerStartY = null
      return
    }
    if (event.clientY < pointerStartY) detach()
    pointerStartY = event.clientY
  }

  const onKeydown = (event: KeyboardEvent): void => {
    if (
      event.defaultPrevented ||
      (event.target instanceof Element &&
        event.target.closest('textarea, input, [contenteditable]'))
    )
      return
    if (
      (isUpwardTimelineKey(event.key) ||
        (event.shiftKey && event.key === ' ')) &&
      !isNestedScroll(event.target)
    )
      detach()
  }

  const attach = (
    nextContainer: HTMLElement,
    nextBottomSentinel: HTMLElement,
    following = isFollowing.value,
  ): void => {
    dispose()
    container.value = nextContainer
    bottomSentinel.value = nextBottomSentinel
    if (following !== isFollowing.value) {
      state.value = following
        ? CodexTimelineScrollState.Following
        : CodexTimelineScrollState.Detached
      if (following) anchor = null
      else captureAnchor()
    }
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          if (
            entries.some((entry) => entry.isIntersecting) &&
            isCodexTimelineAtBottom(nextContainer)
          )
            follow()
        },
        { root: nextContainer, threshold: 1 },
      )
      intersectionObserver.observe(nextBottomSentinel)
    }
  }

  const dispose = (): void => {
    intersectionObserver?.disconnect()
    intersectionObserver = null
    if (animationFrame !== null) cancelAnimationFrame(animationFrame)
    animationFrame = null
    touchStartX = null
    touchStartY = null
    pointerStartY = null
  }

  onScopeDispose(dispose)

  return {
    bottomSentinel,
    container,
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
    restoreReadingAnchor,
    scrollToLatest,
    state: readonly(state),
    attach,
    captureAnchor,
    dispose,
  }
}
