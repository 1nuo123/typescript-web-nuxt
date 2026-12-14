<template>
  <div class="min-h-screen">
    <HomeTopNav />

    <main class="px-4 pt-8 pb-20 sm:px-6 lg:pt-12">
      <div class="mx-auto grid w-full max-w-6xl gap-6">
        <PageContainer
          eyebrow="Account"
          title="个人中心"
          description="查看当前登录账号的基础身份、角色授权上下文，并快速跳转至可用工作区。"
        >
          <template #actions>
            <BaseButton
              variant="secondary"
              size="sm"
              type="button"
              @click="navigateTo(PUBLIC_HOME_ROUTE)"
            >
              <Home class="size-4" aria-hidden="true" />
              <span>返回首页</span>
            </BaseButton>
            <BaseButton
              v-if="canOpenCodex"
              size="sm"
              type="button"
              @click="navigateTo(CODEX_TASKS_ROUTE)"
            >
              <TerminalSquare class="size-4" aria-hidden="true" />
              <span>打开 Codex Remote</span>
            </BaseButton>
            <BaseButton
              v-if="authStore.isAdmin"
              :variant="canOpenCodex ? 'secondary' : 'primary'"
              size="sm"
              type="button"
              @click="navigateTo(ADMIN_ROUTE_PREFIX)"
            >
              <ShieldCheck class="size-4" aria-hidden="true" />
              <span>进入后台</span>
            </BaseButton>
          </template>

          <!-- 顶部光感账号概览横幅 -->
          <section
            class="portal-card-prism flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-line bg-surface/92 p-5 shadow-pop backdrop-blur-xl sm:p-6"
            aria-label="账号摘要"
          >
            <div class="flex min-w-0 items-center gap-4">
              <span
                class="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary text-lg font-bold tracking-tight text-canvas shadow-[0_6px_18px_color-mix(in_srgb,var(--ui-primary)_22%,transparent)] ring-1 ring-inset ring-white/15"
                aria-hidden="true"
              >
                <span
                  class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,color-mix(in_srgb,var(--ui-accent)_60%,transparent),transparent_64%)]"
                />
                <span class="relative">{{ userInitials }}</span>
              </span>
              <div class="grid min-w-0 gap-1.5">
                <div class="flex flex-wrap items-center gap-2">
                  <h2
                    class="m-0 truncate text-lg font-bold tracking-tight text-ink"
                  >
                    {{ principal?.username || '未命名用户' }}
                  </h2>
                  <BaseBadge tone="success">在线会话</BaseBadge>
                  <BaseBadge v-if="authStore.isAdmin" tone="primary">
                    管理员权限
                  </BaseBadge>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2 text-xs text-ink-muted"
                >
                  <span>主体标识：</span>
                  <code
                    class="max-w-[min(22rem,65vw)] truncate rounded-md border border-line bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink"
                  >
                    {{ principal?.subject_id || 'N/A' }}
                  </code>
                  <button
                    v-if="principal?.subject_id"
                    type="button"
                    class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                    @click="copySubjectId"
                  >
                    <Check
                      v-if="copiedSubject"
                      class="size-3.5 text-success"
                      aria-hidden="true"
                    />
                    <Copy v-else class="size-3.5" aria-hidden="true" />
                    <span>{{ copiedSubject ? '已复制' : '复制' }}</span>
                  </button>
                </div>
              </div>
            </div>

            <div
              class="flex items-center gap-6 max-sm:w-full max-sm:justify-between max-sm:border-t max-sm:border-line max-sm:pt-4"
            >
              <div class="grid gap-0.5 text-right max-sm:text-left">
                <span
                  class="font-mono text-[0.65rem] tracking-wider uppercase text-ink-muted"
                >
                  Roles
                </span>
                <strong class="text-lg font-bold text-ink tabular-nums">
                  {{ principal?.roles.length ?? 0 }}
                </strong>
              </div>
              <div class="h-8 w-px bg-line" aria-hidden="true" />
              <div class="grid gap-0.5 text-right max-sm:text-left">
                <span
                  class="font-mono text-[0.65rem] tracking-wider uppercase text-ink-muted"
                >
                  Scopes
                </span>
                <strong class="text-lg font-bold text-accent tabular-nums">
                  {{ principal?.scopes.length ?? 0 }}
                </strong>
              </div>
            </div>
          </section>

          <!-- 双栏详情与色彩分区工作区入口 -->
          <div
            class="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]"
          >
            <article
              class="grid overflow-hidden rounded-2xl border border-line bg-surface/92 shadow-card backdrop-blur-md"
            >
              <header
                class="flex items-start justify-between gap-4 border-b border-line bg-surface-muted/40 px-5 py-4"
              >
                <div>
                  <h2
                    class="m-0 text-[0.95rem] font-semibold tracking-tight text-ink"
                  >
                    当前用户与权限明细
                  </h2>
                  <p class="mt-0.5 mb-0 text-xs leading-relaxed text-ink-muted">
                    会话信息实时映射自当前认证令牌与权限上下文。
                  </p>
                </div>
              </header>

              <dl class="m-0 divide-y divide-line px-5">
                <div
                  class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 py-3.5 text-sm max-sm:grid-cols-1 max-sm:gap-1"
                >
                  <dt class="text-xs font-medium text-ink-muted">用户名</dt>
                  <dd class="m-0 font-semibold text-ink">
                    {{ principal?.username || 'N/A' }}
                  </dd>
                </div>

                <div
                  class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 py-3.5 text-sm max-sm:grid-cols-1 max-sm:gap-1"
                >
                  <dt class="text-xs font-medium text-ink-muted">主体 ID</dt>
                  <dd class="m-0 font-mono text-xs break-all text-ink">
                    {{ principal?.subject_id || 'N/A' }}
                  </dd>
                </div>

                <div
                  class="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-4 py-3.5 text-sm max-sm:grid-cols-1 max-sm:gap-1.5"
                >
                  <dt class="pt-0.5 text-xs font-medium text-ink-muted">
                    角色
                  </dt>
                  <dd class="m-0">
                    <div
                      v-if="principal?.roles.length"
                      class="flex flex-wrap gap-1.5"
                    >
                      <BaseBadge
                        v-for="role in principal.roles"
                        :key="role"
                        :tone="role === 'admin' ? 'primary' : 'neutral'"
                      >
                        {{ role }}
                      </BaseBadge>
                    </div>
                    <span v-else class="text-xs text-ink-muted">No roles</span>
                  </dd>
                </div>

                <div
                  class="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-4 py-3.5 text-sm max-sm:grid-cols-1 max-sm:gap-1.5"
                >
                  <dt class="pt-0.5 text-xs font-medium text-ink-muted">
                    权限范围
                  </dt>
                  <dd class="m-0">
                    <div
                      v-if="principal?.scopes.length"
                      class="flex flex-wrap gap-1.5"
                    >
                      <span
                        v-for="scope in principal.scopes"
                        :key="scope"
                        class="inline-flex items-center rounded-md border border-tech-iris/20 bg-tech-iris-soft/65 px-2 py-0.5 font-mono text-xs text-tech-iris"
                      >
                        {{ scope }}
                      </span>
                    </div>
                    <span v-else class="text-xs text-ink-muted">No scopes</span>
                  </dd>
                </div>
              </dl>
            </article>

            <article
              class="grid overflow-hidden rounded-2xl border border-line bg-surface/92 shadow-card backdrop-blur-md"
            >
              <header
                class="flex items-start justify-between gap-4 border-b border-line bg-surface-muted/40 px-5 py-4"
              >
                <div>
                  <h2
                    class="m-0 text-[0.95rem] font-semibold tracking-tight text-ink"
                  >
                    工作区快捷入口
                  </h2>
                  <p class="mt-0.5 mb-0 text-xs leading-relaxed text-ink-muted">
                    根据当前会话能力自动匹配可进入的功能区域。
                  </p>
                </div>
              </header>

              <div class="grid gap-2.5 p-4">
                <NuxtLink
                  v-for="entry in workspaceEntries"
                  :key="entry.to"
                  :to="entry.to"
                  :style="{ '--card-tone': entry.toneVar }"
                  class="portal-workspace-card group flex items-center gap-3.5 rounded-xl border border-line bg-surface p-3.5 no-underline transition-[border-color,background-color,box-shadow,transform] hover:-translate-y-px hover:border-line-strong hover:bg-elevated hover:shadow-card"
                >
                  <span
                    class="relative grid size-9.5 shrink-0 place-items-center rounded-lg border transition-transform duration-200 group-hover:scale-[1.04]"
                    :class="entry.iconClass"
                    aria-hidden="true"
                  >
                    <component :is="entry.icon" class="size-4" />
                  </span>
                  <span class="relative min-w-0 flex-1">
                    <strong
                      class="block truncate text-sm font-semibold text-ink"
                    >
                      {{ entry.title }}
                    </strong>
                    <span class="mt-0.5 block truncate text-xs text-ink-muted">
                      {{ entry.description }}
                    </span>
                  </span>
                  <ArrowUpRight
                    class="relative size-4 shrink-0 text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                    aria-hidden="true"
                  />
                </NuxtLink>
              </div>

              <footer
                class="flex items-center justify-between gap-3 border-t border-line bg-surface-muted/30 px-5 py-3.5"
              >
                <span class="text-xs text-ink-muted">需要切换其他账号？</span>
                <BaseButton
                  variant="ghost"
                  size="sm"
                  type="button"
                  :loading="logoutPending"
                  @click="handleLogout"
                >
                  <LogOut class="size-3.5 text-danger" aria-hidden="true" />
                  <span class="text-danger">退出当前会话</span>
                </BaseButton>
              </footer>
            </article>
          </div>
        </PageContainer>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowUpRight,
  Check,
  Copy,
  Home,
  LogOut,
  ShieldCheck,
  TerminalSquare,
} from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import {
  ADMIN_ROUTE_PREFIX,
  CODEX_TASKS_ROUTE,
  PUBLIC_HOME_ROUTE,
} from '~/types/routes'

const ACCOUNT_PAGE_TITLE = '个人中心'

definePageMeta({
  layout: 'public',
  title: ACCOUNT_PAGE_TITLE,
  requiresAuth: true,
})

useSeoMeta({
  title: ACCOUNT_PAGE_TITLE,
  description: '当前登录账号的个人中心与上下文信息。',
})

const runtimeConfig = useRuntimeConfig()
const authStore = useAuthStore()
const copiedSubject = ref(false)
const logoutPending = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

const principal = computed(() => authStore.principal)
const userInitials = computed(() => {
  const name = principal.value?.username?.trim()
  if (!name) return 'ME'
  return name.slice(0, 2).toUpperCase()
})

const canOpenCodex = computed(
  () =>
    Boolean(runtimeConfig.public.codexFeatureEnabled) &&
    authStore.isAuthenticated &&
    authStore.canScope(AuthScope.CodexRead),
)

const workspaceEntries = computed(() => [
  {
    title: '首页工作台',
    description: '返回平台统一门户总览与实时会话面板',
    to: PUBLIC_HOME_ROUTE,
    icon: Home,
    toneVar: 'var(--ui-tech-iris)',
    iconClass: 'border-tech-iris/25 bg-tech-iris-soft text-tech-iris',
  },
  ...(canOpenCodex.value
    ? [
        {
          title: 'Codex Remote',
          description: '进入远程开发工作台，管理主机与会话',
          to: CODEX_TASKS_ROUTE,
          icon: TerminalSquare,
          toneVar: 'var(--ui-accent)',
          iconClass: 'border-accent/25 bg-accent-soft text-accent',
        },
      ]
    : []),
  ...(authStore.isAdmin
    ? [
        {
          title: '后台管理控制面',
          description: '管理管理员用户、角色权限、审计与运维状态',
          to: ADMIN_ROUTE_PREFIX,
          icon: ShieldCheck,
          toneVar: 'var(--ui-tech-jade)',
          iconClass: 'border-tech-jade/25 bg-tech-jade-soft text-tech-jade',
        },
      ]
    : []),
])

const copySubjectId = async () => {
  const id = principal.value?.subject_id
  if (!import.meta.client || !navigator.clipboard || !id) return
  try {
    await navigator.clipboard.writeText(id)
    copiedSubject.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedSubject.value = false
    }, 1800)
  } catch {
    copiedSubject.value = false
  }
}

const handleLogout = async () => {
  if (logoutPending.value) return
  logoutPending.value = true
  try {
    const revokePromise = authStore.logout()
    await navigateTo(PUBLIC_HOME_ROUTE)
    await revokePromise
  } finally {
    logoutPending.value = false
  }
}

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})
</script>
