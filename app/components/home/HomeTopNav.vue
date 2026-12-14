<template>
  <header
    class="home-top-nav sticky top-0 z-30 border-b px-4 transition-[border-color,box-shadow,background-color] duration-300 sm:px-6"
    :class="
      isScrolled
        ? 'border-line shadow-card bg-elevated/78 backdrop-blur-xl'
        : 'border-transparent shadow-none bg-transparent'
    "
  >
    <div
      class="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-4"
    >
      <NuxtLink
        class="group flex min-w-0 items-center gap-2.5 no-underline"
        :to="PUBLIC_HOME_ROUTE"
      >
        <span
          class="relative grid size-8.5 flex-none place-items-center overflow-hidden rounded-lg bg-primary text-canvas shadow-[0_3px_12px_color-mix(in_srgb,var(--ui-primary)_22%,transparent)] ring-1 ring-inset ring-white/15"
          aria-hidden="true"
        >
          <span
            class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,color-mix(in_srgb,var(--ui-accent)_55%,transparent),transparent_62%)]"
          />
          <PanelsTopLeft class="relative size-4" />
        </span>
        <span class="grid min-w-0">
          <span
            class="truncate text-[0.9rem] font-semibold tracking-tight text-ink"
          >
            {{ appName }}
          </span>
          <span
            class="truncate font-mono text-[0.65rem] tracking-wider uppercase text-ink-muted max-sm:hidden"
          >
            Workspace
          </span>
        </span>
      </NuxtLink>

      <div class="flex min-w-0 items-center justify-end gap-2.5">
        <div
          class="inline-flex items-center gap-0.5 rounded-lg border border-line bg-surface/85 p-0.5 backdrop-blur-md"
          role="group"
          aria-label="主题"
        >
          <BaseButton
            v-for="theme in themeOptions"
            :key="theme.value"
            class="size-7.5 min-h-7.5 min-w-7.5"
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

        <BaseButton
          v-if="!authStore.isAuthenticated && !hideGuestLogin"
          variant="primary"
          size="sm"
          type="button"
          title="登录"
          @click="goToLogin"
        >
          登录
        </BaseButton>
        <HomeTopNavUserMenu
          v-else-if="authStore.isAuthenticated"
          :username="currentUsername"
          :logout-pending="logoutPending"
          @account="goToAccount"
          @logout="logoutAndReturnHome"
        />
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { Monitor, Moon, PanelsTopLeft, Sun } from '@lucide/vue'
import type { ThemePreference } from '~/types/app'
import { ACCOUNT_ROUTE, LOGIN_ROUTE, PUBLIC_HOME_ROUTE } from '~/types/routes'

const HOME_NAV_SCROLL_THRESHOLD = 4

withDefaults(
  defineProps<{
    /** 页面自身已提供登录入口时隐藏顶栏登录按钮，避免重复入口 */
    hideGuestLogin?: boolean
  }>(),
  { hideGuestLogin: false },
)

const runtimeConfig = useRuntimeConfig()
const authStore = useAuthStore()
const { preference, setTheme } = useTheme()
const isScrolled = ref(false)
const logoutPending = ref(false)

let scrollFrame = 0

const appName = computed(() => {
  return String(runtimeConfig.public.appName || 'Workspace')
})
const currentUsername = computed(() => authStore.principal?.username || 'User')

const themeOptions: Array<{
  value: ThemePreference
  label: string
  icon: typeof Monitor
}> = [
  { value: 'system', label: '跟随系统主题', icon: Monitor },
  { value: 'light', label: '浅色主题', icon: Sun },
  { value: 'dark', label: '深色主题', icon: Moon },
]

const syncScrollState = () => {
  scrollFrame = 0
  isScrolled.value = window.scrollY > HOME_NAV_SCROLL_THRESHOLD
}

const handleScroll = () => {
  if (scrollFrame !== 0) {
    return
  }

  scrollFrame = window.requestAnimationFrame(syncScrollState)
}

const goToLogin = async () => {
  await navigateTo(LOGIN_ROUTE)
}

const goToAccount = async () => {
  await navigateTo(ACCOUNT_ROUTE)
}

const logoutAndReturnHome = async () => {
  if (logoutPending.value) {
    return
  }

  logoutPending.value = true

  try {
    const revokePromise = authStore.logout()
    await navigateTo(PUBLIC_HOME_ROUTE)
    await revokePromise
  } finally {
    logoutPending.value = false
  }
}

onMounted(() => {
  syncScrollState()
  window.addEventListener('scroll', handleScroll, { passive: true })
})

onBeforeUnmount(() => {
  if (scrollFrame !== 0) {
    window.cancelAnimationFrame(scrollFrame)
  }

  window.removeEventListener('scroll', handleScroll)
})
</script>
