<template>
  <header
    class="sticky top-0 z-30 flex min-h-15 items-center justify-between gap-4 border-b border-line bg-elevated/90 px-5 backdrop-blur-xl max-lg:px-4"
  >
    <div class="flex min-w-0 items-center gap-3">
      <BaseButton
        class="app-header__menu hidden max-lg:inline-flex"
        icon
        variant="secondary"
        size="sm"
        type="button"
        :aria-label="
          navigationOpen ? NAVIGATION_CLOSE_LABEL : NAVIGATION_OPEN_LABEL
        "
        :aria-expanded="navigationOpen"
        aria-controls="app-sidebar"
        :title="navigationOpen ? NAVIGATION_CLOSE_LABEL : NAVIGATION_OPEN_LABEL"
        @click="$emit('toggleNavigation')"
      >
        <X v-if="navigationOpen" class="size-4" aria-hidden="true" />
        <Menu v-else class="size-4" aria-hidden="true" />
      </BaseButton>

      <NuxtLink
        class="flex min-w-0 items-center gap-2.5 text-sm font-semibold tracking-tight text-ink no-underline lg:hidden"
        to="/"
      >
        <span
          class="grid size-7.5 shrink-0 place-items-center rounded-lg bg-primary text-canvas shadow-[0_3px_10px_color-mix(in_srgb,var(--ui-primary)_20%,transparent)]"
          aria-hidden="true"
        >
          <PanelsTopLeft class="size-4" />
        </span>
        <span class="truncate">{{ title }}</span>
      </NuxtLink>

      <!-- 桌面端面包屑上下文 -->
      <nav
        v-if="breadcrumbs.length"
        class="hidden min-w-0 items-center gap-1.5 text-[0.8125rem] lg:flex"
        aria-label="页面位置"
      >
        <span class="sr-only">{{ title }}</span>
        <template
          v-for="(crumb, index) in breadcrumbs"
          :key="`${crumb.label}-${index}`"
        >
          <ChevronRight
            v-if="index > 0"
            class="size-3.5 shrink-0 text-ink-muted/65"
            aria-hidden="true"
          />
          <NuxtLink
            v-if="crumb.to && index < breadcrumbs.length - 1"
            :to="crumb.to"
            class="truncate rounded-md px-1.5 py-1 font-medium text-ink-muted no-underline transition-colors hover:bg-surface-muted hover:text-ink"
          >
            {{ crumb.label }}
          </NuxtLink>
          <span
            v-else
            class="truncate px-1.5 py-1 font-semibold text-ink"
            aria-current="page"
          >
            {{ crumb.label }}
          </span>
        </template>
      </nav>
      <NuxtLink
        v-else
        class="hidden min-w-0 items-center gap-2.5 text-sm font-semibold tracking-tight text-ink no-underline lg:flex"
        to="/"
      >
        <span
          class="grid size-7.5 shrink-0 place-items-center rounded-lg bg-primary text-canvas"
          aria-hidden="true"
        >
          <PanelsTopLeft class="size-4" />
        </span>
        <span class="truncate">{{ title }}</span>
      </NuxtLink>
    </div>

    <nav
      v-if="items.length"
      class="flex min-w-0 items-center justify-center gap-1 max-lg:hidden"
      :aria-label="MAIN_NAVIGATION_LABEL"
    >
      <NuxtLink
        v-for="item in items"
        :key="item.to"
        class="inline-flex h-8.5 items-center rounded-lg px-3 text-[0.8125rem] font-medium no-underline transition-colors hover:bg-surface-muted hover:text-ink"
        :class="
          isActive(item)
            ? 'bg-primary-soft font-semibold text-ink'
            : 'text-ink-muted'
        "
        :to="item.to"
        :aria-disabled="item.disabled || undefined"
        @click="item.disabled && $event.preventDefault()"
      >
        {{ item.label }}
      </NuxtLink>
    </nav>

    <div class="flex min-w-0 items-center justify-end gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { ChevronRight, Menu, PanelsTopLeft, X } from '@lucide/vue'
import { DEFAULT_APP_NAME, type AppNavItem } from '~/types/app'

export interface AppBreadcrumbItem {
  label: string
  to?: string
}

const NAVIGATION_CLOSE_LABEL = '关闭导航'
const NAVIGATION_OPEN_LABEL = '打开导航'
const MAIN_NAVIGATION_LABEL = '主导航'

withDefaults(
  defineProps<{
    title?: string
    items?: AppNavItem[]
    breadcrumbs?: AppBreadcrumbItem[]
    navigationOpen?: boolean
  }>(),
  {
    title: DEFAULT_APP_NAME,
    items: () => [],
    breadcrumbs: () => [],
    navigationOpen: false,
  },
)

defineEmits<{
  toggleNavigation: []
}>()

const route = useRoute()

const isActive = (item: AppNavItem) => {
  if (item.exact) {
    return route.fullPath === item.to || route.path === item.to
  }

  if (item.to.includes('#')) {
    return route.fullPath === item.to
  }

  return route.path === item.to || route.path.startsWith(`${item.to}/`)
}
</script>
