import { BREAKPOINTS } from '~/utils/breakpoints'

export const CODEX_LOW_HEIGHT_THRESHOLD_PX = 500
export const CODEX_VERY_LOW_HEIGHT_THRESHOLD_PX = 410

// All consuming components share the same Nuxt state and viewport subscription.
let consumers = 0
let stopViewport: (() => void) | undefined
export const useBreakpoints = () => {
  const width = useState('viewport-width', () => 0)
  const height = useState('viewport-height', () => 0)
  const isCoarsePointer = useState('viewport-coarse-pointer', () => false)

  if (import.meta.client) {
    let attached = false
    onMounted(() => {
      attached = true
      consumers += 1
      if (consumers !== 1) return
      const pointerMedia = window.matchMedia?.('(pointer: coarse)') ?? null
      const syncViewport = () => {
        const visualHeight = window.visualViewport?.height
        width.value = window.innerWidth
        height.value = Math.round(
          typeof visualHeight === 'number' && visualHeight > 0
            ? visualHeight
            : window.innerHeight,
        )
        isCoarsePointer.value = Boolean(pointerMedia?.matches)
        document.documentElement.style.setProperty(
          '--codex-vvh',
          `${height.value}px`,
        )
      }

      syncViewport()
      window.addEventListener('resize', syncViewport, { passive: true })
      window.visualViewport?.addEventListener('resize', syncViewport, {
        passive: true,
      })
      pointerMedia?.addEventListener?.('change', syncViewport)

      stopViewport = () => {
        window.removeEventListener('resize', syncViewport)
        window.visualViewport?.removeEventListener('resize', syncViewport)
        pointerMedia?.removeEventListener?.('change', syncViewport)
        document.documentElement.style.removeProperty('--codex-vvh')
      }
    })
    onBeforeUnmount(() => {
      if (!attached) return
      consumers -= 1
      if (!consumers) {
        stopViewport?.()
        stopViewport = undefined
      }
    })
  }

  return {
    width: readonly(width),
    height: readonly(height),
    isCoarsePointer: readonly(isCoarsePointer),
    isMobile: computed(() => width.value > 0 && width.value < BREAKPOINTS.md),
    isTablet: computed(
      () => width.value >= BREAKPOINTS.md && width.value < BREAKPOINTS.lg,
    ),
    isDesktop: computed(() => width.value >= BREAKPOINTS.lg),
    isLowHeight: computed(
      () => height.value > 0 && height.value <= CODEX_LOW_HEIGHT_THRESHOLD_PX,
    ),
    isVeryLowHeight: computed(
      () =>
        height.value > 0 && height.value <= CODEX_VERY_LOW_HEIGHT_THRESHOLD_PX,
    ),
    isNavigationModal: computed(
      () => width.value > 0 && width.value < BREAKPOINTS.lg,
    ),
  }
}
