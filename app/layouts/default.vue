<template>
  <div
    class="app-frame grid min-h-screen grid-cols-[16rem_minmax(0,1fr)] bg-canvas text-ink max-lg:block"
  >
    <a
      class="fixed top-4 left-4 z-60 -translate-y-[150%] rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-canvas no-underline transition-transform duration-150 focus:translate-y-0"
      href="#main-content"
    >
      {{ SKIP_LINK_LABEL }}
    </a>

    <AppSidebar
      :items="navigationItems"
      :groups="sidebarGroups"
      :brand-title="appName"
      :brand-subtitle="isAdminRoute ? '管理控制面' : 'Workspace'"
      :open="appStore.sidebarOpen"
      @close="appStore.closeSidebar"
    >
      <template v-if="authStore.isAuthenticated" #footer>
        <NuxtLink
          :to="ACCOUNT_ROUTE"
          class="flex items-center gap-2.5 rounded-xl border border-line bg-surface p-2.5 no-underline transition-colors hover:border-line-strong hover:bg-surface-muted/65"
          @click="appStore.closeSidebar"
        >
          <span
            class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-xs font-bold text-canvas"
            aria-hidden="true"
          >
            {{ principalInitials }}
          </span>
          <span class="min-w-0 flex-1">
            <strong class="block truncate text-xs font-semibold text-ink">
              {{ authStore.principal?.username || '当前账号' }}
            </strong>
            <span class="block truncate text-[0.6875rem] text-ink-muted">
              {{ authStore.isAdmin ? '管理员 · 个人中心' : '个人中心' }}
            </span>
          </span>
          <CircleUserRound
            class="size-4 shrink-0 text-ink-muted"
            aria-hidden="true"
          />
        </NuxtLink>
      </template>
    </AppSidebar>

    <div
      class="flex min-w-0 flex-col"
      :aria-hidden="mainHidden || undefined"
      :inert="mainHidden || undefined"
    >
      <AppHeader
        :title="appName"
        :breadcrumbs="breadcrumbs"
        :navigation-open="appStore.sidebarOpen"
        @toggle-navigation="appStore.toggleSidebar"
      >
        <template #actions>
          <div
            class="inline-flex max-w-full items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5 shadow-[0_1px_2px_rgb(16_24_40/0.03)]"
            role="group"
            :aria-label="THEME_GROUP_LABEL"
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
              <span class="sr-only">{{ theme.label }}</span>
            </BaseButton>
          </div>
          <BaseButton
            v-if="showLogoutAction"
            variant="ghost"
            size="sm"
            type="button"
            :loading="logoutPending"
            :title="LOGOUT_BUTTON_LABEL"
            @click="logoutAndRedirect"
          >
            <LogOut class="size-4" aria-hidden="true" />
            <span>{{ LOGOUT_BUTTON_LABEL }}</span>
          </BaseButton>
        </template>
      </AppHeader>

      <main
        id="main-content"
        class="w-full min-w-0 flex-1 px-4 py-5 sm:px-6 xl:px-8 xl:py-7"
        tabindex="-1"
      >
        <div class="mx-auto grid w-full max-w-[76rem] gap-6">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CircleUserRound, LogOut, Monitor, Moon, Sun } from '@lucide/vue'
import type { AppBreadcrumbItem } from '~/components/layout/AppHeader.vue'
import type { AppSidebarGroup } from '~/components/layout/AppSidebar.vue'
import {
  RuntimeFeatureFlag,
  type AppNavItem,
  type ThemePreference,
} from '~/types/app'
import { AuthRole } from '~/types/auth'
import {
  ACCOUNT_ROUTE,
  ADMIN_IDENTITY_ROUTE,
  ADMIN_OPS_ROUTE,
  ADMIN_ROUTE_PREFIX,
  LOGIN_ROUTE,
  PUBLIC_HOME_ROUTE,
} from '~/types/routes'
import {
  ADMIN_IDENTITY_ROUTE_ENTRIES,
  ADMIN_OPS_ROUTE_ENTRIES,
  ADMIN_ROUTE_ENTRY_AUDIT,
  ADMIN_ROUTE_ENTRY_HUB,
  ADMIN_ROUTE_ENTRY_IDENTITY,
  ADMIN_ROUTE_ENTRY_OPS,
  ADMIN_ROUTE_REGISTRY,
} from '~/utils/admin-routes'

interface NavigationConfig {
  items?: AppNavItem[]
}

const runtimeConfig = useRuntimeConfig()
const appConfig = useAppConfig()
const appStore = useAppStore()
const authStore = useAuthStore()
const route = useRoute()
const { preference, setTheme } = useTheme()
const { isNavigationModal } = useBreakpoints()

const SKIP_LINK_LABEL = '跳转到主内容'
const THEME_GROUP_LABEL = '主题'
const LOGOUT_BUTTON_LABEL = '退出'
const SYSTEM_THEME_LABEL = '跟随系统主题'
const LIGHT_THEME_LABEL = '浅色主题'
const DARK_THEME_LABEL = '深色主题'

const appName = computed(() => String(runtimeConfig.public.appName))
const runtimeFeatures = computed<Record<RuntimeFeatureFlag, boolean>>(() => ({
  [RuntimeFeatureFlag.AdminOps]: Boolean(runtimeConfig.public.adminOpsEnabled),
  [RuntimeFeatureFlag.Codex]: Boolean(runtimeConfig.public.codexFeatureEnabled),
}))
const isAdminRoute = computed(() => {
  return (
    route.path === ADMIN_ROUTE_PREFIX ||
    route.path.startsWith(`${ADMIN_ROUTE_PREFIX}/`)
  )
})

const filterItems = (candidates: AppNavItem[]) => {
  const runtimeEnabled = candidates.filter((item) => {
    return (
      !item.requiredRuntimeFlag ||
      runtimeFeatures.value[item.requiredRuntimeFlag]
    )
  })
  const routeScoped = runtimeEnabled.filter((item) => {
    return isAdminRoute.value || !item.requiredRoles?.includes(AuthRole.Admin)
  })
  return authStore.filterNavigationItems(routeScoped)
}

const navigationItems = computed(() => {
  const items =
    (appConfig.navigation as NavigationConfig | undefined)?.items ?? []
  return filterItems(items.length > 0 ? items : APP_NAVIGATION_ITEMS)
})

const sidebarGroups = computed<AppSidebarGroup[]>(() => {
  if (!isAdminRoute.value) {
    return [{ title: '工作台', items: navigationItems.value }]
  }

  const portalBaseItems = APP_NAVIGATION_ITEMS.filter(
    (item) => !item.requiredRoles?.includes(AuthRole.Admin),
  )
  const workspaceItems = filterItems([
    ...portalBaseItems,
    { ...ADMIN_ROUTE_ENTRY_HUB, exact: true },
  ])

  const businessItems = filterItems([
    { ...ADMIN_ROUTE_ENTRY_IDENTITY, exact: true },
    ...ADMIN_IDENTITY_ROUTE_ENTRIES.map((entry) => ({
      ...entry,
      label: entry.title,
    })),
    ADMIN_ROUTE_ENTRY_AUDIT,
  ])

  const opsItems = filterItems([
    { ...ADMIN_ROUTE_ENTRY_OPS, exact: true },
    ...ADMIN_OPS_ROUTE_ENTRIES.map((entry) => ({
      ...entry,
      label: entry.title,
    })),
  ])

  return [
    { title: '工作区与总览', items: workspaceItems },
    { title: '业务后台', items: businessItems },
    { title: '运维控制面', items: opsItems },
  ].filter((group) => group.items.length > 0)
})

const breadcrumbs = computed<AppBreadcrumbItem[]>(() => {
  if (!isAdminRoute.value) {
    return [{ label: '工作台', to: PUBLIC_HOME_ROUTE }]
  }

  const crumbs: AppBreadcrumbItem[] = [
    { label: '后台总览', to: ADMIN_ROUTE_PREFIX },
  ]

  if (route.path === ADMIN_ROUTE_PREFIX) {
    return crumbs
  }

  if (route.path.startsWith(`${ADMIN_IDENTITY_ROUTE}/`)) {
    crumbs.push({ label: '身份管理', to: ADMIN_IDENTITY_ROUTE })
  } else if (route.path.startsWith(`${ADMIN_OPS_ROUTE}/`)) {
    crumbs.push({ label: '运维控制面', to: ADMIN_OPS_ROUTE })
  }

  const matched = ADMIN_ROUTE_REGISTRY.find((entry) => entry.to === route.path)
  if (matched) {
    crumbs.push({ label: matched.title })
  }

  return crumbs
})

const principalInitials = computed(() => {
  const name = authStore.principal?.username?.trim()
  return name ? name.slice(0, 2).toUpperCase() : 'AD'
})

const mainHidden = computed(
  () => appStore.sidebarOpen && isNavigationModal.value,
)
const showLogoutAction = computed(
  () => isAdminRoute.value && authStore.isAuthenticated,
)
const logoutPending = ref(false)

const logoutAndRedirect = async () => {
  logoutPending.value = true

  try {
    const revokePromise = authStore.logout()
    await navigateTo(LOGIN_ROUTE)
    await revokePromise
  } finally {
    logoutPending.value = false
  }
}

const themeOptions: Array<{
  value: ThemePreference
  label: string
  icon: typeof Monitor
}> = [
  { value: 'system', label: SYSTEM_THEME_LABEL, icon: Monitor },
  { value: 'light', label: LIGHT_THEME_LABEL, icon: Sun },
  { value: 'dark', label: DARK_THEME_LABEL, icon: Moon },
]
</script>
