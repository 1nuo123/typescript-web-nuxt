<template>
  <aside
    id="app-sidebar"
    class="app-sidebar sticky top-0 z-40 h-screen min-w-0 border-r border-line bg-elevated max-lg:pointer-events-none max-lg:fixed max-lg:inset-0 max-lg:w-full max-lg:border-r-0 max-lg:bg-transparent"
    :class="{ 'app-sidebar--open': open, 'max-lg:pointer-events-auto': open }"
    :aria-hidden="navigationHidden || undefined"
    :inert="navigationHidden || undefined"
    @keydown="handleKeydown"
  >
    <div
      ref="panelElement"
      class="app-sidebar__panel relative z-1 flex h-full min-w-0 flex-col bg-elevated max-lg:w-[min(18.5rem,calc(100vw-3rem))] max-lg:border-r max-lg:border-line max-lg:shadow-pop max-lg:transition-transform max-lg:duration-200"
      :class="open ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-full'"
    >
      <div
        class="flex min-h-15 shrink-0 items-center justify-between gap-3 border-b border-line px-4"
      >
        <NuxtLink
          class="flex min-w-0 items-center gap-2.5 no-underline"
          to="/"
          @click="$emit('close')"
        >
          <span
            class="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-primary text-canvas shadow-[0_3px_10px_color-mix(in_srgb,var(--ui-primary)_20%,transparent)] ring-1 ring-inset ring-white/15"
            aria-hidden="true"
          >
            <span
              class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,color-mix(in_srgb,var(--ui-accent)_55%,transparent),transparent_62%)]"
            />
            <PanelsTopLeft class="relative size-4" />
          </span>
          <span class="grid min-w-0">
            <span
              class="truncate text-sm font-semibold tracking-tight text-ink"
            >
              {{ brandTitle }}
            </span>
            <span
              class="truncate text-[0.6875rem] leading-tight text-ink-muted"
            >
              {{ brandSubtitle }}
            </span>
          </span>
        </NuxtLink>

        <BaseButton
          class="hidden max-lg:inline-flex"
          icon
          variant="ghost"
          size="sm"
          aria-label="关闭导航"
          title="关闭导航"
          @click="$emit('close')"
        >
          <X class="size-4" aria-hidden="true" />
        </BaseButton>
      </div>

      <nav class="flex-1 overflow-y-auto px-3 py-4" aria-label="次级导航">
        <div v-if="resolvedGroups.length" class="grid gap-5">
          <section
            v-for="group in resolvedGroups"
            :key="group.title"
            class="grid gap-1"
          >
            <p
              v-if="group.title"
              class="m-0 px-2.5 pb-1 text-[0.6875rem] font-semibold tracking-wider uppercase text-ink-muted"
            >
              {{ group.title }}
            </p>
            <NuxtLink
              v-for="item in group.items"
              :key="item.to"
              class="app-sidebar__link group flex min-h-9 min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-[0.8125rem] font-medium no-underline transition-colors"
              :class="
                isActive(item)
                  ? 'bg-primary-soft font-semibold text-ink'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
              "
              :to="item.to"
              :aria-disabled="item.disabled || undefined"
              @click="handleClick($event, item)"
            >
              <component
                :is="resolveNavIcon(item.to)"
                class="size-4 shrink-0 transition-colors"
                :class="
                  isActive(item)
                    ? 'text-ink'
                    : 'text-ink-muted group-hover:text-ink'
                "
                aria-hidden="true"
              />
              <span class="truncate">{{ item.label }}</span>
            </NuxtLink>
          </section>
        </div>

        <p
          v-else-if="!$slots.default"
          class="m-0 rounded-xl border border-dashed border-line p-4 text-xs leading-relaxed text-ink-muted"
        >
          导航插槽已准备好，可供功能模块接入。
        </p>

        <slot />
      </nav>

      <footer v-if="$slots.footer" class="shrink-0 border-t border-line p-3">
        <slot name="footer" />
      </footer>
    </div>

    <button
      v-if="open"
      class="hidden max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:left-[min(18.5rem,calc(100vw-3rem))] max-lg:z-0 max-lg:block max-lg:border-0 max-lg:bg-[rgb(15_18_24/0.46)] max-lg:backdrop-blur-xs"
      type="button"
      aria-label="关闭导航"
      @click="$emit('close')"
    />
  </aside>
</template>

<script setup lang="ts">
import {
  Activity,
  Compass,
  FileSearch,
  Home,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  PanelsTopLeft,
  ScrollText,
  Server,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  TerminalSquare,
  UserCog,
  Users,
  X,
} from '@lucide/vue'
import { DEFAULT_APP_NAME, type AppNavItem } from '~/types/app'
import {
  ADMIN_AUDIT_ROUTE,
  ADMIN_IDENTITY_ROLES_ROUTE,
  ADMIN_IDENTITY_ROUTE,
  ADMIN_IDENTITY_SCOPES_ROUTE,
  ADMIN_IDENTITY_USERS_ROUTE,
  ADMIN_OPS_LOGS_ROUTE,
  ADMIN_OPS_ROUTE,
  ADMIN_OPS_SECURITY_ROUTE,
  ADMIN_OPS_SETTINGS_ROUTE,
  ADMIN_OPS_SYSTEM_ROUTE,
  ADMIN_OPS_TASKS_ROUTE,
  ADMIN_ROUTE_PREFIX,
  CODEX_TASKS_ROUTE,
  PUBLIC_HOME_ROUTE,
} from '~/types/routes'
import { mediaMaxWidth } from '~/utils/breakpoints'

export interface AppSidebarGroup {
  title: string
  items: AppNavItem[]
}

const props = withDefaults(
  defineProps<{
    open?: boolean
    items?: AppNavItem[]
    groups?: AppSidebarGroup[]
    brandTitle?: string
    brandSubtitle?: string
  }>(),
  {
    open: false,
    items: () => [],
    groups: () => [],
    brandTitle: DEFAULT_APP_NAME,
    brandSubtitle: 'Control Plane',
  },
)

const emit = defineEmits<{
  close: []
}>()

const route = useRoute()
const compactViewport = ref(false)
const panelElement = ref<HTMLElement | null>(null)
let compactMedia: MediaQueryList | undefined
let previouslyFocusedElement: HTMLElement | null = null

const resolvedGroups = computed<AppSidebarGroup[]>(() => {
  const nonEmptyGroups = props.groups.filter((group) => group.items.length > 0)
  if (nonEmptyGroups.length > 0) {
    return nonEmptyGroups
  }
  if (props.items.length > 0) {
    return [{ title: '导航', items: props.items }]
  }
  return []
})

const iconByRoute: Record<string, typeof Home> = {
  [PUBLIC_HOME_ROUTE]: Home,
  [CODEX_TASKS_ROUTE]: TerminalSquare,
  [ADMIN_ROUTE_PREFIX]: LayoutDashboard,
  [ADMIN_IDENTITY_ROUTE]: Users,
  [ADMIN_IDENTITY_USERS_ROUTE]: UserCog,
  [ADMIN_IDENTITY_ROLES_ROUTE]: Shield,
  [ADMIN_IDENTITY_SCOPES_ROUTE]: KeyRound,
  [ADMIN_AUDIT_ROUTE]: FileSearch,
  [ADMIN_OPS_ROUTE]: Activity,
  [ADMIN_OPS_SYSTEM_ROUTE]: Server,
  [ADMIN_OPS_TASKS_ROUTE]: ListTodo,
  [ADMIN_OPS_LOGS_ROUTE]: ScrollText,
  [ADMIN_OPS_SETTINGS_ROUTE]: SlidersHorizontal,
  [ADMIN_OPS_SECURITY_ROUTE]: ShieldAlert,
}

const resolveNavIcon = (target: string) => {
  return iconByRoute[target] ?? Compass
}

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

const syncCompactViewport = () => {
  compactViewport.value = compactMedia?.matches ?? false
}

if (import.meta.client) {
  onMounted(() => {
    if (typeof window.matchMedia !== 'function') {
      return
    }

    compactMedia = window.matchMedia(mediaMaxWidth('lg'))
    syncCompactViewport()
    compactMedia.addEventListener('change', syncCompactViewport)
    window.addEventListener('keydown', handleGlobalKeydown)
  })

  onBeforeUnmount(() => {
    compactMedia?.removeEventListener('change', syncCompactViewport)
    window.removeEventListener('keydown', handleGlobalKeydown)
  })
}

const navigationHidden = computed(() => compactViewport.value && !props.open)

const isActive = (item: AppNavItem) => {
  if (item.exact) {
    return route.fullPath === item.to || route.path === item.to
  }

  if (item.to.includes('#')) {
    return route.fullPath === item.to
  }

  return route.path === item.to || route.path.startsWith(`${item.to}/`)
}

const handleClick = (event: MouseEvent, item: AppNavItem) => {
  if (item.disabled) {
    event.preventDefault()
    return
  }

  emit('close')
}

const getFocusableElements = () => {
  return Array.from(
    panelElement.value?.querySelectorAll<HTMLElement>(focusableSelector) ?? [],
  ).filter((element) => {
    return (
      !element.hasAttribute('disabled') &&
      element.getAttribute('aria-disabled') !== 'true'
    )
  })
}

const focusFirstElement = () => {
  getFocusableElements()[0]?.focus()
}

const restoreFocus = () => {
  previouslyFocusedElement?.focus()
  previouslyFocusedElement = null
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    emit('close')
    return
  }

  if (event.key !== 'Tab' || !props.open || !compactViewport.value) {
    return
  }

  const focusableElements = getFocusableElements()
  const firstElement = focusableElements[0]
  const lastElement = focusableElements.at(-1)

  if (!firstElement || !lastElement) {
    event.preventDefault()
    return
  }

  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault()
    lastElement.focus()
    return
  }

  if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault()
    firstElement.focus()
  }
}

const handleGlobalKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.open && compactViewport.value) {
    emit('close')
  }
}

watch(
  () => props.open,
  async (open, wasOpen) => {
    if (!import.meta.client) {
      return
    }

    if (open) {
      previouslyFocusedElement = document.activeElement as HTMLElement | null
      await nextTick()
      focusFirstElement()
      return
    }

    if (wasOpen) {
      await nextTick()
      restoreFocus()
    }
  },
)
</script>
