<template>
  <div
    class="portal-ambient grid min-h-screen grid-rows-[auto_minmax(0,1fr)] bg-canvas text-ink"
  >
    <header class="px-4 pt-4 sm:px-6">
      <div
        class="mx-auto flex min-h-12 w-full max-w-6xl items-center justify-between gap-4"
      >
        <NuxtLink
          class="inline-flex min-w-0 items-center gap-2.5 no-underline"
          :to="PUBLIC_HOME_ROUTE"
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
          <span class="truncate text-sm font-semibold tracking-tight text-ink">
            {{ appName }}
          </span>
        </NuxtLink>

        <div
          class="inline-flex items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5 shadow-[0_1px_2px_rgb(16_24_40/0.03)]"
          role="group"
          aria-label="主题"
        >
          <BaseButton
            v-for="theme in themeOptions"
            :key="theme.value"
            class="size-7 min-h-7 min-w-7"
            icon
            size="sm"
            :variant="preference === theme.value ? 'primary' : 'ghost'"
            :aria-label="theme.label"
            :aria-pressed="preference === theme.value"
            :title="theme.label"
            @click="setTheme(theme.value)"
          >
            <component :is="theme.icon" class="size-3.5" aria-hidden="true" />
          </BaseButton>
        </div>
      </div>
    </header>

    <main
      class="grid place-items-center px-4 pt-4 pb-12 sm:px-6 max-sm:items-center"
    >
      <div class="w-[min(100%,27.5rem)]">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Monitor, Moon, PanelsTopLeft, Sun } from '@lucide/vue'
import type { ThemePreference } from '~/types/app'
import { PUBLIC_HOME_ROUTE } from '~/types/routes'

const runtimeConfig = useRuntimeConfig()
const { preference, setTheme } = useTheme()

const appName = computed(() =>
  String(runtimeConfig.public.appName || 'Workspace'),
)

const themeOptions: Array<{
  value: ThemePreference
  label: string
  icon: typeof Monitor
}> = [
  { value: 'system', label: '跟随系统主题', icon: Monitor },
  { value: 'light', label: '浅色主题', icon: Sun },
  { value: 'dark', label: '深色主题', icon: Moon },
]
</script>
