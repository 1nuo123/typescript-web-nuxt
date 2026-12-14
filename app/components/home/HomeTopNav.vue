<template>
  <header
    class="home-top-nav sticky top-0 z-30 border-b bg-elevated/82 px-4 backdrop-blur-xl transition-[border-color,box-shadow,background-color] duration-200 sm:px-6"
    :class="
      isScrolled ? 'border-line shadow-card' : 'border-transparent shadow-none'
    "
  >
    <div
      class="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-4"
    >
      <div class="flex min-w-0 items-center gap-6">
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
              Workspace Portal
            </span>
          </span>
        </NuxtLink>

        <nav
          v-if="portalLinks.length > 1"
          class="hidden items-center gap-1 rounded-xl border border-line/70 bg-surface/65 p-1 backdrop-blur-md md:flex"
          aria-label="门户导航"
        >
          <NuxtLink
            v-for="link in portalLinks"
            :key="link.to"
            :to="link.to"
            class="inline-flex h-7.5 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium no-underline transition-[background-color,color,box-shadow]"
            :class="
              isLinkActive(link.to, link.exact)
                ? 'bg-elevated text-ink shadow-[0_1px_2px_rgb(18_17_20/0.06)] ring-1 ring-line'
                : 'text-ink-muted hover:text-ink'
            "
          >
            <span
              v-if="isLinkActive(link.to, link.exact)"
              class="size-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span>{{ link.label }}</span>
          </NuxtLink>
        </nav>
      </div>

      <div class="flex min-w-0 items-center justify-end gap-2.5">
        <div
          class="inline-flex items-center gap-0.5 rounded-lg border border-line bg-surface/85 p-0.5 backdrop-blur-md max-sm:hidden"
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

        <template v-if="!authStore.isAuthenticated">
          <NuxtLink
            :to="REGISTER_ROUTE"
            class="inline-flex h-8 items-center rounded-lg px-2.5 text-[0.8125rem] font-medium text-ink-muted no-underline transition-colors hover:bg-surface-muted hover:text-ink max-sm:hidden"
          >
            注册
          </NuxtLink>
          <BaseButton
            variant="primary"
            size="sm"
            type="button"
            title="登录"
            @click="goToLogin"
          >
            登录
          </BaseButton>
        </template>
        <HomeTopNavUserMenu
          v-else
          :username="currentUsername"
          :role-label="roleLabel"
          :show-codex="canOpenCodex"
          :show-admin="authStore.isAdmin"
          :logout-pending="logoutPending"
          @account="goToAccount"
          @codex="goToCodex"
          @admin="goToAdmin"
          @logout="logoutAndReturnHome"
        />
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { Monitor, Moon, PanelsTopLeft, Sun } from '@lucide/vue'
import type { ThemePreference } from '~/types/app'
import { AuthScope } from '~/types/auth'
import {
  ACCOUNT_ROUTE,
  ADMIN_ROUTE_PREFIX,
  CODEX_TASKS_ROUTE,
  LOGIN_ROUTE,
  PUBLIC_HOME_ROUTE,
  REGISTER_ROUTE,
} from '~/types/routes'

const HOME_NAV_SCROLL_THRESHOLD = 4

const runtimeConfig = useRuntimeConfig()
const authStore = useAuthStore()
const route = useRoute()
const { preference, setTheme } = useTheme()
const isScrolled = ref(false)
const logoutPending = ref(false)

let scrollFrame = 0

const appName = computed(() => {
  return String(runtimeConfig.public.appName || 'Workspace')
})
const currentUsername = computed(() => authStore.principal?.username || 'User')
const roleLabel = computed(() => (authStore.isAdmin ? '管理员' : '已认证成员'))
const canOpenCodex = computed(
  () =>
    Boolean(runtimeConfig.public.codexFeatureEnabled) &&
    authStore.isAuthenticated &&
    authStore.canScope(AuthScope.CodexRead),
)

const portalLinks = computed(() => {
  const items: Array<{ label: string; to: string; exact?: boolean }> = [
    { label: '首页', to: PUBLIC_HOME_ROUTE, exact: true },
  ]

  if (!authStore.isAuthenticated) {
    return items
  }

  if (canOpenCodex.value) {
    items.push({ label: 'Codex Remote', to: CODEX_TASKS_ROUTE })
  }

  items.push({ label: '个人中心', to: ACCOUNT_ROUTE })

  if (authStore.isAdmin) {
    items.push({ label: '后台管理', to: ADMIN_ROUTE_PREFIX })
  }

  return items
})

const isLinkActive = (target: string, exact = false) => {
  if (exact) {
    return route.path === target
  }
  return route.path === target || route.path.startsWith(`${target}/`)
}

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

const goToCodex = async () => {
  await navigateTo(CODEX_TASKS_ROUTE)
}

const goToAdmin = async () => {
  await navigateTo(ADMIN_ROUTE_PREFIX)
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
