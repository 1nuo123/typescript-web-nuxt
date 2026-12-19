import { nextTick, onMounted, onScopeDispose, ref, watch, type Ref } from 'vue'
import { BREAKPOINTS } from '~/utils/breakpoints'

export const CODEX_COMPOSER_DESKTOP_MAX_HEIGHT_PX = 240
export const CODEX_COMPOSER_MOBILE_VIEWPORT_RATIO = 0.35

const CODEX_COMPOSER_MIN_HEIGHT_PX = 38
const DEFAULT_HEADER_AND_CHROME_ESTIMATE_PX = 144

/** 编辑器一次调整前后的尺寸，供父级在布局变化前后恢复阅读锚点。 */
export interface CodexComposerViewportHeightChange {
  previousHeight: number
  nextHeight: number
}

interface CodexComposerViewportOptions {
  textarea: Ref<HTMLTextAreaElement | null>
  content: Ref<string>
  onBeforeHeightChange?: (change: CodexComposerViewportHeightChange) => void
  onHeightChange?: (change: CodexComposerViewportHeightChange) => void
}

/**
 * L01 & L07: 协调编辑器内容、visualViewport 和软键盘。
 * 用可视高度减去页头、提示、底栏非输入部分和最小阅读高度计算最大输入高度，
 * 确保 844×390 横屏至少保留 120 px 时间线、375×360 至少保留 100 px 时间线。
 */
export const useCodexComposerViewport = (
  options: CodexComposerViewportOptions,
) => {
  const isOverflowing = ref(false)
  const currentMaxHeight = ref(CODEX_COMPOSER_DESKTOP_MAX_HEIGHT_PX)

  const getViewportWidth = (): number =>
    import.meta.client ? window.innerWidth : BREAKPOINTS.lg

  const getViewportHeight = (): number =>
    import.meta.client
      ? Math.round(window.visualViewport?.height ?? window.innerHeight)
      : 900

  const measureNonTextareaChromeHeight = (
    textarea: HTMLTextAreaElement,
  ): number => {
    const root = textarea.closest<HTMLElement>('.codex-conversation')
    if (!root) return DEFAULT_HEADER_AND_CHROME_ESTIMATE_PX
    const timeline = root.querySelector<HTMLElement>(
      '[aria-label="会话时间线"]',
    )
    const dock = textarea.closest<HTMLElement>('.codex-composer-dock')
    // The mounted reading region already excludes notices, history pagination and dock spacing.
    const shell = root.closest<HTMLElement>('.codex-shell')
    if (timeline && shell)
      return Math.max(
        0,
        shell.clientHeight - timeline.clientHeight - textarea.offsetHeight,
      )
    const header = root.querySelector<HTMLElement>('.codex-conversation-header')
    return (
      (header?.offsetHeight ?? 52) +
      (dock ? Math.max(0, dock.offsetHeight - textarea.offsetHeight) : 56)
    )
  }

  const getMaximumHeight = (textarea?: HTMLTextAreaElement | null): number => {
    const viewportWidth = getViewportWidth()
    const viewportHeight = getViewportHeight()
    const isNarrow = viewportWidth < BREAKPOINTS.md
    const isLowHeight = viewportHeight <= 500
    const minTimelineHeight = viewportWidth >= 500 ? 124 : 104
    const chromeHeight = textarea
      ? measureNonTextareaChromeHeight(textarea)
      : DEFAULT_HEADER_AND_CHROME_ESTIMATE_PX

    // 预算约束：无论横屏还是窄屏，绝不挤掉时间线的最小阅读高度
    const budgetBasedMax = Math.floor(
      viewportHeight - chromeHeight - minTimelineHeight,
    )

    if (isNarrow || isLowHeight) {
      const ratioMax = Math.floor(
        viewportHeight * CODEX_COMPOSER_MOBILE_VIEWPORT_RATIO,
      )
      return Math.max(
        CODEX_COMPOSER_MIN_HEIGHT_PX,
        Math.min(
          CODEX_COMPOSER_DESKTOP_MAX_HEIGHT_PX,
          ratioMax,
          budgetBasedMax,
        ),
      )
    }

    return Math.max(
      CODEX_COMPOSER_MIN_HEIGHT_PX,
      Math.min(CODEX_COMPOSER_DESKTOP_MAX_HEIGHT_PX, budgetBasedMax),
    )
  }

  const resizeTextarea = (): void => {
    const textarea = options.textarea.value
    if (!textarea) return

    const maximumHeight = getMaximumHeight(textarea)
    currentMaxHeight.value = maximumHeight
    const previousHeight = textarea.offsetHeight
    const previousStyleHeight = textarea.style.height
    textarea.style.maxHeight = 'none'
    textarea.style.height = 'auto'
    const naturalHeight = textarea.scrollHeight
    const nextHeight = Math.min(
      Math.max(
        naturalHeight,
        Math.min(CODEX_COMPOSER_MIN_HEIGHT_PX, maximumHeight),
      ),
      maximumHeight,
    )
    const change = { previousHeight, nextHeight }
    if (Math.abs(previousHeight - nextHeight) > 0.5) {
      textarea.style.height = previousStyleHeight
      options.onBeforeHeightChange?.(change)
    }

    textarea.style.maxHeight = `${maximumHeight}px`
    textarea.style.height = `${nextHeight}px`
    const overflowing = naturalHeight > nextHeight + 2
    isOverflowing.value = overflowing
    textarea.style.overflowY = overflowing ? 'auto' : 'hidden'

    if (Math.abs(previousHeight - nextHeight) > 0.5)
      options.onHeightChange?.(change)
  }

  const resizeAfterDomCommit = (): void => {
    void nextTick(resizeTextarea)
  }

  const visualViewport = import.meta.client ? window.visualViewport : null
  let observer: ResizeObserver | undefined
  const observeLayout = () => {
    observer?.disconnect()
    const textarea = options.textarea.value
    if (!textarea || typeof ResizeObserver === 'undefined') return
    let previousWidth = textarea.clientWidth
    let previousChrome = measureNonTextareaChromeHeight(textarea)
    observer = new ResizeObserver(() => {
      const chrome = measureNonTextareaChromeHeight(textarea)
      const width = textarea.clientWidth
      if (
        !width ||
        (width === previousWidth && Math.abs(chrome - previousChrome) < 2)
      )
        return
      previousWidth = width
      previousChrome = chrome
      resizeAfterDomCommit()
    })
    observer.observe(textarea)
    const root = textarea.closest('.codex-conversation')
    for (const node of root?.querySelectorAll(
      '.codex-composer-dock, [aria-label="会话时间线"]',
    ) ?? [])
      observer.observe(node)
    const body = root?.children[1]
    if (body) observer.observe(body)
  }
  const listenForViewportChanges = (): void => {
    observeLayout()
    window.addEventListener('resize', resizeAfterDomCommit, { passive: true })
    visualViewport?.addEventListener('resize', resizeAfterDomCommit, {
      passive: true,
    })
    visualViewport?.addEventListener('scroll', resizeAfterDomCommit, {
      passive: true,
    })
  }

  const stopListeningForViewportChanges = (): void => {
    observer?.disconnect()
    window.removeEventListener('resize', resizeAfterDomCommit)
    visualViewport?.removeEventListener('resize', resizeAfterDomCommit)
    visualViewport?.removeEventListener('scroll', resizeAfterDomCommit)
  }

  watch(options.textarea, observeLayout, { flush: 'post' })
  watch(options.content, resizeAfterDomCommit, {
    flush: 'post',
  })
  onMounted(() => {
    listenForViewportChanges()
    resizeAfterDomCommit()
  })
  onScopeDispose(stopListeningForViewportChanges)

  return { resizeTextarea, isOverflowing, currentMaxHeight }
}
