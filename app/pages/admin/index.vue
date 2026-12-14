<template>
  <PageContainer
    eyebrow="Control Plane"
    title="后台总览"
    description="业务治理与运维控制面按权限边界隔离承载，以下入口已按当前登录主体自动裁剪。"
  >
    <section
      class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-5 py-4 shadow-card"
      aria-label="当前治理上下文"
    >
      <div class="flex flex-wrap items-center gap-3">
        <span
          class="inline-flex items-center gap-2 text-xs font-medium text-ink-muted"
        >
          <span class="size-2 rounded-full bg-success" aria-hidden="true" />
          <span>当前主体：</span>
          <strong class="font-semibold text-ink">{{
            authStore.principal?.username || 'Admin'
          }}</strong>
        </span>
        <span class="h-3.5 w-px bg-line max-sm:hidden" aria-hidden="true" />
        <span class="text-xs text-ink-muted tabular-nums">
          已生效授权 {{ authStore.scopes.length }} 项
        </span>
      </div>
      <BaseBadge tone="primary">
        {{ visibleModules.length }} 个可用控制模块
      </BaseBadge>
    </section>

    <section
      class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12"
      aria-label="后台模块"
    >
      <NuxtLink
        v-for="item in visibleModules"
        :key="item.to"
        :style="{ '--card-tone': moduleToneVar(item.to) }"
        class="portal-workspace-card group flex min-h-36 min-w-0 flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-5 no-underline shadow-card transition-[border-color,box-shadow,transform,background-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:bg-elevated hover:shadow-pop lg:col-span-4"
        :to="item.to"
      >
        <div class="relative flex items-start justify-between gap-3">
          <span
            class="grid size-10 shrink-0 place-items-center rounded-xl border transition-transform duration-200 group-hover:scale-[1.04]"
            :class="moduleIconClass(item.to)"
            aria-hidden="true"
          >
            <component :is="moduleIcon(item.to)" class="size-[1.125rem]" />
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span
              class="rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold"
              :class="moduleTagClass(item.to)"
            >
              {{ moduleTag(item.to) }}
            </span>
            <ArrowUpRight
              class="size-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
              aria-hidden="true"
            />
          </span>
        </div>

        <div class="relative grid gap-1">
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
import { Activity, ArrowUpRight, FileSearch, Users } from '@lucide/vue'
import { AuthRole } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import { ADMIN_AUDIT_ROUTE, ADMIN_OPS_ROUTE, LOGIN_ROUTE } from '~/types/routes'
import { ADMIN_HUB_ROUTE_ENTRIES } from '~/utils/admin-routes'

const ADMIN_OVERVIEW_TITLE = '后台总览'

definePageMeta({
  title: ADMIN_OVERVIEW_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
})

const authStore = useAuthStore()
const runtimeConfig = useRuntimeConfig()
const runtimeFeatures = computed<Record<RuntimeFeatureFlag, boolean>>(() => ({
  [RuntimeFeatureFlag.AdminOps]: Boolean(runtimeConfig.public.adminOpsEnabled),
  [RuntimeFeatureFlag.Codex]: Boolean(runtimeConfig.public.codexFeatureEnabled),
}))

const visibleModules = computed(() => {
  return ADMIN_HUB_ROUTE_ENTRIES.filter((item) => {
    const runtimeEnabled =
      !item.requiredRuntimeFlag ||
      runtimeFeatures.value[item.requiredRuntimeFlag]

    return runtimeEnabled && authStore.can(item)
  })
})

const moduleIcon = (to: string) => {
  if (to === ADMIN_AUDIT_ROUTE) return FileSearch
  if (to === ADMIN_OPS_ROUTE) return Activity
  return Users
}

const moduleTag = (to: string) => {
  return to === ADMIN_OPS_ROUTE ? '运维控制面' : '业务后台'
}

const moduleToneVar = (to: string) => {
  if (to === ADMIN_AUDIT_ROUTE) return 'var(--ui-accent)'
  if (to === ADMIN_OPS_ROUTE) return 'var(--ui-tech-jade)'
  return 'var(--ui-tech-iris)'
}

const moduleIconClass = (to: string) => {
  if (to === ADMIN_AUDIT_ROUTE) {
    return 'border-accent/25 bg-accent-soft text-accent'
  }
  if (to === ADMIN_OPS_ROUTE) {
    return 'border-tech-jade/25 bg-tech-jade-soft text-tech-jade'
  }
  return 'border-tech-iris/25 bg-tech-iris-soft text-tech-iris'
}

const moduleTagClass = (to: string) => {
  if (to === ADMIN_AUDIT_ROUTE) {
    return 'border-accent/20 bg-accent-soft/75 text-accent'
  }
  if (to === ADMIN_OPS_ROUTE) {
    return 'border-tech-jade/20 bg-tech-jade-soft/75 text-tech-jade'
  }
  return 'border-tech-iris/20 bg-tech-iris-soft/75 text-tech-iris'
}
</script>
