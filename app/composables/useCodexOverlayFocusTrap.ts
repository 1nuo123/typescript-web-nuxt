import { nextTick, onScopeDispose, watch, type Ref } from 'vue'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

interface CodexOverlayFocusTrapOptions {
  active: Ref<boolean>
  container: Ref<HTMLElement | null>
  backgroundSelector?: string
  initialFocusSelector?: string
  onEscape?: () => void
}

const isElementVisible = (element: HTMLElement): boolean => {
  if (
    element.tabIndex < 0 ||
    element.matches(':disabled') ||
    element.closest('[inert]')
  )
    return false
  if (element.getAttribute('aria-hidden') === 'true') return false
  const style = window.getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  return element.getClientRects().length > 0
}

/**
 * L04: 为覆盖态侧栏/全屏上下文面板提供可访问焦点锁定与背景 inert 隔离。
 * 切回并排停靠展示或组件卸载时立即解除 inert 与焦点锁，确保无残留锁。
 */
export const useCodexOverlayFocusTrap = (
  options: CodexOverlayFocusTrapOptions,
) => {
  let previousActiveElement: HTMLElement | null = null
  let inertElements: HTMLElement[] = []
  let listening = false

  const getFocusableElements = (): HTMLElement[] => {
    const root = options.container.value
    if (!root) return []
    return Array.from(
      root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter(isElementVisible)
  }

  const handleKeydown = (event: KeyboardEvent): void => {
    if (
      !options.active.value ||
      event.defaultPrevented ||
      event.isComposing ||
      options.container.value?.closest('[inert]')
    )
      return
    if (event.key === 'Escape') {
      if (
        event.target instanceof Element &&
        event.target.closest('details[open]')
      )
        return
      event.preventDefault()
      event.stopPropagation()
      options.onEscape?.()
      return
    }
    if (event.key !== 'Tab') return
    const focusables = getFocusableElements()
    const root = options.container.value
    if (!focusables.length) {
      event.preventDefault()
      root?.focus()
      return
    }
    const first = focusables[0]!
    const last = focusables[focusables.length - 1]!
    const active = document.activeElement as HTMLElement | null
    const inside = Boolean(active && root?.contains(active))

    if (!inside || !active || !focusables.includes(active)) {
      event.preventDefault()
      const target = event.shiftKey ? last : first
      target.focus()
      return
    }
    if (event.shiftKey && (active === first || active === root)) {
      event.preventDefault()
      last.focus()
      return
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const applyBackgroundInert = (): void => {
    if (!import.meta.client) return
    const selector = options.backgroundSelector ?? '[data-codex-overlay-inert]'
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(selector),
    ).filter((element) => !options.container.value?.contains(element))
    inertElements = []
    for (const element of candidates) {
      if (!element.inert) {
        element.inert = true
        inertElements.push(element)
      }
    }
  }

  const releaseBackgroundInert = (): void => {
    for (const element of inertElements) {
      element.inert = false
    }
    inertElements = []
  }

  const deactivate = (restoreFocus: boolean): void => {
    if (listening && import.meta.client) {
      window.removeEventListener('keydown', handleKeydown, true)
      listening = false
    }
    releaseBackgroundInert()
    const trigger = previousActiveElement
    if (restoreFocus && trigger) {
      void nextTick(() => {
        if (listening || document.activeElement?.closest('[aria-modal="true"]'))
          return
        if (trigger.isConnected && isElementVisible(trigger))
          trigger.focus({ preventScroll: true })
        else
          document
            .querySelector<HTMLElement>(
              '.codex-conversation-header [aria-label^="会话上下文"]',
            )
            ?.focus({ preventScroll: true })
      })
    }
    previousActiveElement = null
  }

  const activate = async (): Promise<void> => {
    if (!import.meta.client) return
    previousActiveElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    if (!listening) {
      window.addEventListener('keydown', handleKeydown, true)
      listening = true
    }
    await nextTick()
    if (!options.active.value) return
    const root = options.container.value
    if (!root) return
    const preferred = options.initialFocusSelector
      ? root.querySelector<HTMLElement>(options.initialFocusSelector)
      : null
    const focusTarget =
      (preferred && isElementVisible(preferred) ? preferred : null) ??
      getFocusableElements()[0] ??
      root
    if (
      root.contains(document.activeElement) &&
      document.activeElement !== root
    ) {
      applyBackgroundInert()
      return
    }
    focusTarget.focus({ preventScroll: true })
    applyBackgroundInert()
  }

  watch(
    [options.active, options.container],
    ([isActive, root], [wasActive]) => {
      if (!import.meta.client) return
      if (isActive && root) {
        if (!wasActive || !listening) void activate()
      } else if (wasActive || listening) {
        // 仅在面板关闭时归还焦点；切到并排停靠展示时释放锁但不强行抢走当前面板内焦点
        const activeInside = Boolean(
          options.container.value?.contains(document.activeElement),
        )
        deactivate(!activeInside)
      }
    },
    { immediate: true, flush: 'post' },
  )

  onScopeDispose(() => {
    deactivate(true)
  })

  return {
    release: () => deactivate(true),
  }
}
