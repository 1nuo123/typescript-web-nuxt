<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-150"
      leave-active-class="transition-opacity duration-150"
      enter-from-class="opacity-0"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="base-modal fixed inset-0 z-60 grid place-items-center p-4"
        :class="surfaceClass"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        :aria-describedby="description ? descriptionId : undefined"
        @keydown.esc.stop="$emit('close')"
        @keydown.tab="handleTab"
      >
        <button
          class="base-modal__backdrop absolute inset-0 border-0 bg-[rgb(15_18_24/0.52)] backdrop-blur-xs"
          type="button"
          aria-label="关闭弹窗"
          tabindex="-1"
          @click="$emit('close')"
        />
        <section
          ref="panelElement"
          class="relative grid max-h-[min(42rem,calc(100vh-2rem))] overflow-hidden rounded-2xl border border-line bg-elevated shadow-pop"
          :class="panelSizeClasses[size]"
          tabindex="-1"
        >
          <header
            class="flex items-start justify-between gap-4 border-b border-line px-5 py-4"
          >
            <div>
              <h2
                v-if="title"
                :id="titleId"
                class="m-0 text-base font-semibold tracking-tight text-ink"
              >
                {{ title }}
              </h2>
              <p
                v-if="description"
                :id="descriptionId"
                class="mt-1 mb-0 text-sm leading-relaxed text-ink-muted"
              >
                {{ description }}
              </p>
            </div>
            <BaseButton
              icon
              variant="ghost"
              size="sm"
              aria-label="关闭弹窗"
              title="关闭弹窗"
              @click="$emit('close')"
            >
              <X class="size-4" aria-hidden="true" />
            </BaseButton>
          </header>
          <div class="overflow-auto p-5">
            <slot />
          </div>
          <footer
            v-if="$slots.footer"
            class="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-surface-muted/40 px-5 py-4"
          >
            <slot name="footer" />
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { X } from '@lucide/vue'
import { UI_SURFACE_CLASS } from '~/utils/ui-surface'

const surfaceClass = inject(UI_SURFACE_CLASS, '')

type ModalSize = 'sm' | 'md' | 'lg'

const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    description?: string
    size?: ModalSize
  }>(),
  {
    title: '',
    description: '',
    size: 'md',
  },
)

defineEmits<{
  close: []
}>()

const panelSizeClasses: Record<ModalSize, string> = {
  sm: 'w-[min(100%,28rem)]',
  md: 'w-[min(100%,34rem)]',
  lg: 'w-[min(100%,48rem)]',
}

const fallbackId = useId()
const panelElement = ref<HTMLElement | null>(null)
const previousActiveElement = ref<HTMLElement | null>(null)
const previousBodyOverflow = ref<string | null>(null)
const appliedRootInert = ref(false)
const titleId = computed(() => `modal-${fallbackId}-title`)
const descriptionId = computed(() => `modal-${fallbackId}-description`)

const focusableSelector = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const getFocusableElements = () => {
  return Array.from(
    panelElement.value?.querySelectorAll<HTMLElement>(focusableSelector) ?? [],
  ).filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(':disabled, [type="hidden"]') &&
      !element.closest('[hidden], [inert]') &&
      getComputedStyle(element).display !== 'none',
  )
}

const restoreDocumentState = () => {
  if (!import.meta.client) {
    return
  }

  if (appliedRootInert.value) {
    const appRoot = document.getElementById('__nuxt')
    if (appRoot) {
      appRoot.inert = false
    }
    appliedRootInert.value = false
  }

  if (previousBodyOverflow.value !== null) {
    document.body.style.overflow = previousBodyOverflow.value
    previousBodyOverflow.value = null
  }

  if (previousActiveElement.value?.isConnected) {
    previousActiveElement.value.focus()
  }
  previousActiveElement.value = null
}

const handleTab = (event: KeyboardEvent) => {
  const focusableElements = getFocusableElements()

  if (!focusableElements.length) {
    event.preventDefault()
    panelElement.value?.focus()
    return
  }

  const firstElement = focusableElements.at(0)
  const lastElement = focusableElements.at(-1)

  if (!firstElement || !lastElement) {
    return
  }

  const active = document.activeElement as HTMLElement | null
  const insidePanel = Boolean(active && panelElement.value?.contains(active))

  if (!insidePanel) {
    event.preventDefault()
    const target = event.shiftKey ? lastElement : firstElement
    target.focus()
    return
  }

  if (
    event.shiftKey &&
    (active === firstElement || active === panelElement.value)
  ) {
    event.preventDefault()
    lastElement.focus()
    return
  }

  if (!event.shiftKey && active === lastElement) {
    event.preventDefault()
    firstElement.focus()
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (!import.meta.client) {
      return
    }

    if (isOpen) {
      previousActiveElement.value =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      previousBodyOverflow.value = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      const appRoot = document.getElementById('__nuxt')
      if (appRoot && !appRoot.inert) {
        appRoot.inert = true
        appliedRootInert.value = true
      }

      await nextTick()
      if (!props.open || panelElement.value?.contains(document.activeElement))
        return
      const focusTarget = getFocusableElements()[0] ?? panelElement.value
      focusTarget?.focus()
      return
    }

    restoreDocumentState()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  restoreDocumentState()
})
</script>
