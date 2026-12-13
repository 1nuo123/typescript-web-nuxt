<template>
  <PageContainer
    eyebrow="运维控制面"
    title="运维控制面"
    description="运维观测与运行时控制与业务后台严格隔离，入口按系统、任务与安全权限自动匹配。"
  >
    <template #actions>
      <BaseBadge tone="primary">
        {{ visibleModules.length }} 个运维子模块
      </BaseBadge>
    </template>

    <section
      class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12"
      aria-label="运维模块"
    >
      <NuxtLink
        v-for="item in visibleModules"
        :key="item.to"
        class="group flex min-h-36 min-w-0 flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-5 no-underline shadow-card transition-[border-color,box-shadow,transform,background-color] duration-150 hover:-translate-y-0.5 hover:border-line-strong hover:bg-elevated hover:shadow-pop lg:col-span-4"
        :to="item.to"
      >
        <div class="flex items-start justify-between gap-3">
          <span
            class="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-muted text-ink transition-colors group-hover:border-primary/15 group-hover:bg-primary group-hover:text-canvas"
            aria-hidden="true"
          >
            <component :is="entryIcon(item.to)" class="size-[1.125rem]" />
          </span>
          <ArrowUpRight
            class="size-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
            aria-hidden="true"
          />
        </div>

        <div class="grid gap-1">
          <h2 class="m-0 text-base font-semibold tracking-tight text-ink">
            {{ item.title }}
          </h2>
          <p class="m-0 text-[0.8125rem] leading-relaxed text-ink-muted">
            {{ item.description }}
          </p>
        </div>
      </NuxtLink>
    </section>
  </PageContainer>
</template>

<script setup lang="ts">
import {
  ArrowUpRight,
  ListTodo,
  ScrollText,
  Server,
  ShieldAlert,
  SlidersHorizontal,
} from '@lucide/vue'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import {
  ADMIN_OPS_LOGS_ROUTE,
  ADMIN_OPS_SECURITY_ROUTE,
  ADMIN_OPS_SETTINGS_ROUTE,
  ADMIN_OPS_SYSTEM_ROUTE,
  LOGIN_ROUTE,
} from '~/types/routes'
import { ADMIN_OPS_ROUTE_ENTRIES } from '~/utils/admin-routes'

const OPS_PAGE_TITLE = '运维控制面'

definePageMeta({
  title: OPS_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.SystemRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.OpsOnly,
  requiredRuntimeFlag: RuntimeFeatureFlag.AdminOps,
})

const authStore = useAuthStore()

const visibleModules = computed(() =>
  ADMIN_OPS_ROUTE_ENTRIES.filter((item) => authStore.can(item)),
)

const entryIcon = (to: string) => {
  if (to === ADMIN_OPS_SETTINGS_ROUTE) return SlidersHorizontal
  if (to === ADMIN_OPS_LOGS_ROUTE) return ScrollText
  if (to === ADMIN_OPS_SECURITY_ROUTE) return ShieldAlert
  if (to === ADMIN_OPS_SYSTEM_ROUTE) return Server
  return ListTodo
}
</script>
