<template>
  <div class="min-h-screen">
    <HomeTopNav />

    <main class="px-4 pt-8 pb-20 sm:px-6 lg:pt-14">
      <div class="mx-auto grid w-full max-w-6xl gap-10 lg:gap-12">
        <section
          class="grid min-w-0 grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1.12fr)_minmax(22rem,0.88fr)] lg:gap-12"
        >
          <div class="grid min-w-0 gap-6">
            <div class="flex flex-wrap items-center gap-2.5">
              <span
                class="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-muted shadow-[0_1px_2px_rgb(16_24_40/0.03)]"
              >
                <span
                  class="size-2 rounded-full"
                  :class="
                    authStore.isAuthenticated ? 'bg-success' : 'bg-ink-muted/50'
                  "
                  aria-hidden="true"
                />
                <span>{{ heroStatusBadge }}</span>
              </span>
            </div>

            <div class="grid gap-3.5">
              <h1
                class="m-0 text-4xl font-bold tracking-tight text-ink sm:text-[2.85rem] sm:leading-[1.08]"
              >
                首页工作台
              </h1>
              <p class="m-0 max-w-xl text-[0.975rem] leading-7 text-ink-muted">
                集中查看当前会话状态与权限边界，无缝切换远程开发工作台、个人中心及系统治理控制面。
              </p>
            </div>

            <div
              class="flex flex-wrap items-center gap-2.5 max-sm:grid max-sm:grid-cols-1"
            >
              <BaseButton size="lg" type="button" @click="handlePrimaryAction">
                <component
                  :is="primaryActionIcon"
                  class="size-4"
                  aria-hidden="true"
                />
                <span>{{ primaryActionLabel }}</span>
              </BaseButton>

              <BaseButton
                v-if="authStore.isAuthenticated && canOpenCodex"
                variant="secondary"
                size="lg"
                type="button"
                @click="navigateTo(ACCOUNT_ROUTE)"
              >
                <UserRound class="size-4" aria-hidden="true" />
                <span>个人中心</span>
              </BaseButton>

              <BaseButton
                v-if="!authStore.isAuthenticated"
                variant="secondary"
                size="lg"
                type="button"
                @click="navigateTo(REGISTER_ROUTE)"
              >
                <UserPlus class="size-4" aria-hidden="true" />
                <span>创建账号</span>
              </BaseButton>

              <BaseButton
                v-if="authStore.isAuthenticated && authStore.isAdmin"
                variant="secondary"
                size="lg"
                type="button"
                @click="navigateTo(ADMIN_ROUTE_PREFIX)"
              >
                <ShieldCheck class="size-4" aria-hidden="true" />
                <span>进入后台</span>
              </BaseButton>
            </div>
          </div>

          <section
            id="session-overview"
            class="overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
            aria-labelledby="session-overview-title"
          >
            <header
              class="flex items-center justify-between gap-4 border-b border-line bg-surface-muted/45 px-5 py-4"
            >
              <div class="flex min-w-0 items-center gap-3">
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-sm font-bold text-ink shadow-[0_1px_2px_rgb(16_24_40/0.03)]"
                  aria-hidden="true"
                >
                  {{ sessionInitials }}
                </span>
                <div class="min-w-0">
                  <p class="m-0 text-xs font-medium text-ink-muted">
                    当前会话上下文
                  </p>
                  <h2
                    id="session-overview-title"
                    class="mt-0.5 mb-0 truncate text-base font-semibold tracking-tight text-ink"
                  >
                    {{ sessionHeading }}
                  </h2>
                </div>
              </div>
              <BaseBadge
                :tone="authStore.isAuthenticated ? 'success' : 'neutral'"
              >
                {{ sessionStatusLabel }}
              </BaseBadge>
            </header>

            <dl
              class="m-0 grid grid-cols-2 divide-x divide-y divide-line max-sm:grid-cols-1 max-sm:divide-x-0"
            >
              <div
                v-for="metric in sessionMetrics"
                :key="metric.label"
                class="grid gap-1 px-5 py-4"
              >
                <dt class="text-xs font-medium text-ink-muted">
                  {{ metric.label }}
                </dt>
                <dd
                  class="m-0 truncate text-sm font-semibold text-ink tabular-nums"
                >
                  {{ metric.value }}
                </dd>
              </div>
            </dl>

            <footer
              class="flex items-center justify-between gap-3 border-t border-line bg-surface-muted/30 px-5 py-3 text-xs text-ink-muted"
            >
              <span>{{ sessionFooterNote }}</span>
              <NuxtLink
                :to="authStore.isAuthenticated ? ACCOUNT_ROUTE : LOGIN_ROUTE"
                class="inline-flex shrink-0 items-center gap-1 font-medium text-ink no-underline hover:text-accent"
              >
                <span>{{
                  authStore.isAuthenticated ? '详情' : '立即登录'
                }}</span>
                <ArrowUpRight class="size-3.5" aria-hidden="true" />
              </NuxtLink>
            </footer>
          </section>
        </section>

        <section
          class="grid gap-5 border-t border-line pt-8"
          aria-labelledby="quick-actions-title"
        >
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="grid gap-1">
              <p
                class="m-0 text-xs font-semibold tracking-wider uppercase text-ink-muted"
              >
                Workspaces & Shortcuts
              </p>
              <h2
                id="quick-actions-title"
                class="m-0 text-xl font-bold tracking-tight text-ink"
              >
                工作区与快捷入口
              </h2>
            </div>
            <BaseBadge tone="neutral">
              {{ quickActions.length }} 个可用入口
            </BaseBadge>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <NuxtLink
              v-for="action in quickActions"
              :key="action.to"
              :to="action.to"
              class="group relative flex min-h-32 min-w-0 flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-5 no-underline shadow-card transition-[border-color,box-shadow,transform,background-color] duration-150 hover:-translate-y-0.5 hover:border-line-strong hover:bg-elevated hover:shadow-pop"
            >
              <div class="flex items-start justify-between gap-3">
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-muted text-ink transition-colors group-hover:border-primary/15 group-hover:bg-primary group-hover:text-canvas"
                  aria-hidden="true"
                >
                  <component :is="action.icon" class="size-[1.125rem]" />
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span
                    class="rounded-full bg-surface-muted px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink-muted"
                  >
                    {{ action.tag }}
                  </span>
                  <ArrowUpRight
                    class="size-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                    aria-hidden="true"
                  />
                </span>
              </div>

              <div class="grid min-w-0 gap-1">
                <strong
                  class="truncate text-[0.95rem] font-semibold tracking-tight text-ink"
                >
                  {{ action.title }}
                </strong>
                <span class="text-[0.8125rem] leading-relaxed text-ink-muted">
                  {{ action.description }}
                </span>
              </div>
            </NuxtLink>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowUpRight,
  LogIn,
  ShieldCheck,
  TerminalSquare,
  UserPlus,
  UserRound,
} from '@lucide/vue'
import { AuthScope, AuthSessionStatus } from '~/types/auth'
import {
  ACCOUNT_ROUTE,
  ADMIN_ROUTE_PREFIX,
  CODEX_TASKS_ROUTE,
  LOGIN_ROUTE,
  REGISTER_ROUTE,
} from '~/types/routes'

const HOME_PAGE_TITLE = '首页'

definePageMeta({
  layout: 'public',
  title: HOME_PAGE_TITLE,
})

useSeoMeta({
  title: HOME_PAGE_TITLE,
})

const runtimeConfig = useRuntimeConfig()
const authStore = useAuthStore()

const canOpenCodex = computed(
  () =>
    Boolean(runtimeConfig.public.codexFeatureEnabled) &&
    authStore.isAuthenticated &&
    authStore.canScope(AuthScope.CodexRead),
)

const heroStatusBadge = computed(() => {
  if (!authStore.isAuthenticated) {
    return 'Workspace Portal · 统一门户'
  }
  return `会话在线 · ${authStore.principal?.username || '已登录用户'}`
})

const primaryActionLabel = computed(() => {
  if (!authStore.isAuthenticated) {
    return '登录账号'
  }
  return canOpenCodex.value ? '打开 Codex Remote' : '进入个人中心'
})

const primaryActionIcon = computed(() => {
  if (!authStore.isAuthenticated) {
    return LogIn
  }
  return canOpenCodex.value ? TerminalSquare : UserRound
})

const sessionStatusLabel = computed(() => {
  return authStore.isAuthenticated ? '已登录' : '访客模式'
})

const sessionInitials = computed(() => {
  const name = authStore.principal?.username?.trim()
  if (!name) return 'GW'
  return name.slice(0, 2).toUpperCase()
})

const sessionHeading = computed(() => {
  return authStore.isAuthenticated
    ? `你好，${authStore.principal?.username || '用户'}`
    : '登录后解锁完整工作区'
})

const sessionFooterNote = computed(() => {
  return authStore.isAuthenticated
    ? '权限范围与工作区入口已按当前凭证同步'
    : '当前处于公开访客视图，登录后自动载入权限'
})

const sessionMetrics = computed(() => {
  const principal = authStore.principal

  return [
    {
      label: '当前用户',
      value: principal?.username || 'Guest',
    },
    {
      label: '鉴权状态',
      value:
        authStore.status === AuthSessionStatus.Authenticated
          ? 'Ready · 已就绪'
          : 'Waiting · 待认证',
    },
    {
      label: '角色身份',
      value: principal?.roles.join(' / ') || '暂无角色',
    },
    {
      label: '权限范围',
      value: principal?.scopes.length
        ? `${principal.scopes.length} 项授权`
        : '暂无授权',
    },
  ]
})

const quickActions = computed(() => {
  if (!authStore.isAuthenticated) {
    return [
      {
        title: '登录账号',
        description: '验证身份凭证并恢复你的专属工作区与会话状态。',
        tag: '身份认证',
        to: LOGIN_ROUTE,
        icon: LogIn,
      },
      {
        title: '创建账号',
        description: '注册新的平台账号，完成后自动建立登录会话。',
        tag: '新用户',
        to: REGISTER_ROUTE,
        icon: UserPlus,
      },
    ]
  }

  return [
    ...(canOpenCodex.value
      ? [
          {
            title: 'Codex Remote',
            description: '连接你的远程主机、浏览项目仓库并协同执行开发会话。',
            tag: '远程工作台',
            to: CODEX_TASKS_ROUTE,
            icon: TerminalSquare,
          },
        ]
      : []),
    {
      title: '个人中心',
      description: '查看账号主体信息、角色绑定与完整授权 Scope 清单。',
      tag: '账号与权限',
      to: ACCOUNT_ROUTE,
      icon: UserRound,
    },
    ...(authStore.isAdmin
      ? [
          {
            title: '后台管理',
            description: '统一治理身份权限、业务审计事件与系统运维控制面。',
            tag: '系统治理',
            to: ADMIN_ROUTE_PREFIX,
            icon: ShieldCheck,
          },
        ]
      : []),
  ]
})

const handlePrimaryAction = async () => {
  if (!authStore.isAuthenticated) {
    await navigateTo(LOGIN_ROUTE)
    return
  }
  await navigateTo(canOpenCodex.value ? CODEX_TASKS_ROUTE : ACCOUNT_ROUTE)
}
</script>
