<template>
  <PageContainer
    eyebrow="业务后台"
    title="身份管理"
    description="集中管理后台管理员账号、角色体系与最小权限单元 Scope。"
  >
    <template #actions>
      <BaseBadge :tone="canManage ? 'success' : 'neutral'">
        {{ canManage ? '读写管理模式' : '只读检视模式' }}
      </BaseBadge>
    </template>

    <section
      class="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-12"
      aria-label="身份管理模块"
    >
      <NuxtLink
        v-for="item in ADMIN_IDENTITY_ROUTE_ENTRIES"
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
import { ArrowUpRight, KeyRound, Shield, UserCog } from '@lucide/vue'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import {
  ADMIN_IDENTITY_ROLES_ROUTE,
  ADMIN_IDENTITY_SCOPES_ROUTE,
  LOGIN_ROUTE,
} from '~/types/routes'
import { ADMIN_IDENTITY_ROUTE_ENTRIES } from '~/utils/admin-routes'

const IDENTITY_PAGE_TITLE = '身份管理'

definePageMeta({
  title: IDENTITY_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.AuthRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.BusinessAdmin,
})

const authStore = useAuthStore()
const canManage = computed(() => authStore.canScope(AuthScope.AuthManage))

const entryIcon = (to: string) => {
  if (to === ADMIN_IDENTITY_ROLES_ROUTE) return Shield
  if (to === ADMIN_IDENTITY_SCOPES_ROUTE) return KeyRound
  return UserCog
}
</script>
