<template>
  <div class="min-h-screen">
    <HomeTopNav />

    <main class="px-4 pt-8 pb-20 sm:px-6 lg:pt-14">
      <div class="mx-auto grid w-full max-w-6xl gap-12 lg:gap-14">
        <!-- 主视觉：左侧编辑排版 + 右侧精密遥测会话卡片 -->
        <section
          class="grid min-w-0 grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(24rem,0.92fr)] lg:gap-12"
        >
          <div class="grid min-w-0 gap-6">
            <div class="flex flex-wrap items-center gap-2.5">
              <span
                class="inline-flex items-center gap-2 rounded-full border border-line bg-surface/88 px-3 py-1 text-xs font-medium text-ink shadow-[0_1px_2px_rgb(18_17_20/0.04)] backdrop-blur-md"
              >
                <span class="relative flex size-2" aria-hidden="true">
                  <span
                    class="absolute inline-flex size-full animate-ping rounded-full opacity-55"
                    :class="
                      authStore.isAuthenticated ? 'bg-tech-jade' : 'bg-accent'
                    "
                  />
                  <span
                    class="relative inline-flex size-2 rounded-full"
                    :class="
                      authStore.isAuthenticated ? 'bg-tech-jade' : 'bg-accent'
                    "
                  />
                </span>
                <span>{{ heroStatusBadge }}</span>
                <span class="h-3 w-px bg-line" aria-hidden="true" />
                <span
                  class="font-mono text-[0.6875rem] tracking-wider uppercase"
                  :class="
                    authStore.isAuthenticated ? 'text-tech-jade' : 'text-accent'
                  "
                >
                  {{ authStore.isAuthenticated ? 'LIVE' : 'PORTAL' }}
                </span>
              </span>
            </div>

            <div class="grid gap-4">
              <h1
                class="portal-headline-metal m-0 text-[2.45rem] font-bold leading-[1.06] tracking-[-0.035em] sm:text-[3.15rem]"
              >
                首页工作台
              </h1>
              <p
                class="m-0 max-w-xl text-[0.98rem] leading-[1.75] text-ink-muted"
              >
                精密协同的数字工作空间 ——
                集中呈现当前身份会话与授权边界，顺滑连接远程开发工作台、个人中心与系统治理控制面。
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
                <ArrowUpRight class="size-4 opacity-80" aria-hidden="true" />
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

            <!-- 精密微指标条 -->
            <div
              class="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line/80 pt-5 text-xs text-ink-muted"
            >
              <span class="inline-flex items-center gap-2">
                <span
                  class="size-1.5 rounded-full bg-accent"
                  aria-hidden="true"
                />
                <span>实时双向通道</span>
              </span>
              <span class="inline-flex items-center gap-2">
                <span
                  class="size-1.5 rounded-full bg-tech-iris"
                  aria-hidden="true"
                />
                <span>最小权限隔离</span>
              </span>
              <span class="inline-flex items-center gap-2">
                <span
                  class="size-1.5 rounded-full bg-tech-jade"
                  aria-hidden="true"
                />
                <span>自适应明暗光感</span>
              </span>
            </div>
          </div>

          <!-- 精密光感会话仪表面板 -->
          <section
            id="session-overview"
            class="portal-card-prism rounded-2xl border border-line bg-surface/90 shadow-pop backdrop-blur-xl"
            aria-labelledby="session-overview-title"
          >
            <header
              class="flex items-center justify-between gap-4 border-b border-line px-5 py-4"
            >
              <div class="flex min-w-0 items-center gap-3">
                <span
                  class="relative grid size-10.5 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary text-sm font-bold tracking-tight text-canvas ring-1 ring-inset ring-white/15"
                  aria-hidden="true"
                >
                  <span
                    class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,color-mix(in_srgb,var(--ui-accent)_58%,transparent),transparent_65%)]"
                  />
                  <span class="relative">{{ sessionInitials }}</span>
                </span>
                <div class="min-w-0">
                  <p
                    class="m-0 font-mono text-[0.65rem] font-medium tracking-wider uppercase text-ink-muted"
                  >
                    Session Telemetry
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
                :tone="authStore.isAuthenticated ? 'success' : 'primary'"
              >
                {{ sessionStatusLabel }}
              </BaseBadge>
            </header>

            <!-- 光学信号链路拓扑条 -->
            <div class="border-b border-line bg-surface-muted/45 px-5 py-3.5">
              <div
                class="grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2"
                aria-hidden="true"
              >
                <span
                  class="inline-flex items-center gap-1.5 rounded-lg border border-accent/25 bg-accent-soft/80 px-2.5 py-1 font-mono text-[0.6875rem] font-medium text-accent"
                >
                  <Cpu class="size-3" />
                  <span>GATEWAY</span>
                </span>

                <span
                  class="portal-signal-track h-0.5 rounded-full bg-line-strong/70"
                >
                  <span class="portal-signal-beam" />
                </span>

                <span
                  class="inline-flex items-center gap-1.5 rounded-lg border border-tech-iris/25 bg-tech-iris-soft/80 px-2.5 py-1 font-mono text-[0.6875rem] font-medium text-tech-iris"
                >
                  <KeyRound class="size-3" />
                  <span>SESSION</span>
                </span>

                <span
                  class="portal-signal-track h-0.5 rounded-full bg-line-strong/70"
                >
                  <span
                    class="portal-signal-beam"
                    style="animation-delay: 0.7s"
                  />
                </span>

                <span
                  class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[0.6875rem] font-medium"
                  :class="
                    authStore.isAuthenticated
                      ? 'border-tech-jade/30 bg-tech-jade-soft/85 text-tech-jade'
                      : 'border-line bg-surface text-ink-muted'
                  "
                >
                  <Layers class="size-3" />
                  <span>WORKSPACE</span>
                </span>
              </div>
            </div>

            <dl
              class="m-0 grid grid-cols-2 divide-x divide-y divide-line max-sm:grid-cols-1 max-sm:divide-x-0"
            >
              <div
                v-for="metric in sessionMetrics"
                :key="metric.label"
                class="grid gap-1 px-5 py-3.5 transition-colors hover:bg-surface-muted/35"
              >
                <dt class="flex items-center justify-between gap-2 text-xs">
                  <span class="font-medium text-ink-muted">{{
                    metric.label
                  }}</span>
                  <span
                    class="font-mono text-[0.625rem] tracking-wider uppercase text-ink-muted/70"
                  >
                    {{ metric.code }}
                  </span>
                </dt>
                <dd
                  class="m-0 truncate text-sm font-semibold text-ink tabular-nums"
                >
                  {{ metric.value }}
                </dd>
              </div>
            </dl>

            <footer
              class="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-muted/30 px-5 py-3 text-xs text-ink-muted"
            >
              <div
                v-if="previewScopes.length"
                class="flex min-w-0 flex-wrap items-center gap-1.5"
              >
                <span
                  v-for="scope in previewScopes"
                  :key="scope"
                  class="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[0.6875rem] text-ink"
                >
                  {{ scope }}
                </span>
                <span
                  v-if="extraScopeCount > 0"
                  class="font-mono text-[0.6875rem] text-ink-muted"
                >
                  +{{ extraScopeCount }}
                </span>
              </div>
              <span v-else>{{ sessionFooterNote }}</span>

              <NuxtLink
                :to="authStore.isAuthenticated ? ACCOUNT_ROUTE : LOGIN_ROUTE"
                class="inline-flex shrink-0 items-center gap-1 font-medium text-ink no-underline transition-colors hover:text-accent"
              >
                <span>{{
                  authStore.isAuthenticated ? '完整上下文' : '立即登录'
                }}</span>
                <ArrowUpRight class="size-3.5" aria-hidden="true" />
              </NuxtLink>
            </footer>
          </section>
        </section>

        <!-- 色彩分区工作区 Bento 卡片 -->
        <section
          class="grid gap-5 border-t border-line pt-9"
          aria-labelledby="quick-actions-title"
        >
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="grid gap-1">
              <p
                class="m-0 font-mono text-[0.7rem] font-semibold tracking-[0.14em] uppercase text-accent"
              >
                Workspaces &amp; Shortcuts
              </p>
              <h2
                id="quick-actions-title"
                class="m-0 text-xl font-bold tracking-tight text-ink sm:text-[1.35rem]"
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
              :style="{ '--card-tone': action.toneVar }"
              class="portal-workspace-card group flex min-h-40 min-w-0 flex-col justify-between gap-5 rounded-2xl border border-line bg-surface/92 p-5 no-underline shadow-card backdrop-blur-md transition-[border-color,box-shadow,transform,background-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:bg-elevated hover:shadow-pop"
            >
              <div class="relative flex items-start justify-between gap-3">
                <span
                  class="grid size-11 shrink-0 place-items-center rounded-xl border transition-transform duration-200 group-hover:scale-[1.04]"
                  :class="action.iconBadgeClass"
                  aria-hidden="true"
                >
                  <component :is="action.icon" class="size-5" />
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span
                    class="rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold"
                    :class="action.tagClass"
                  >
                    {{ action.tag }}
                  </span>
                  <ArrowUpRight
                    class="size-4 shrink-0 text-ink-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                    aria-hidden="true"
                  />
                </span>
              </div>

              <div class="relative grid min-w-0 gap-2">
                <div class="grid gap-1">
                  <strong
                    class="truncate text-base font-semibold tracking-tight text-ink"
                  >
                    {{ action.title }}
                  </strong>
                  <span class="text-[0.8125rem] leading-relaxed text-ink-muted">
                    {{ action.description }}
                  </span>
                </div>
                <div
                  class="flex items-center justify-between gap-2 pt-1 font-mono text-[0.6875rem] text-ink-muted/85"
                >
                  <span class="truncate">{{ action.to }}</span>
                  <span
                    class="opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                  >
                    ENTER →
                  </span>
                </div>
              </div>
            </NuxtLink>
          </div>
        </section>

        <!-- 极简架构工艺特性栏 -->
        <section
          class="grid gap-5 border-t border-line pt-9"
          aria-labelledby="platform-pillars-title"
        >
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div class="grid gap-1">
              <p
                class="m-0 font-mono text-[0.7rem] font-semibold tracking-[0.14em] uppercase text-ink-muted"
              >
                System Craft
              </p>
              <h2
                id="platform-pillars-title"
                class="m-0 text-base font-semibold tracking-tight text-ink"
              >
                平台核心能力架构
              </h2>
            </div>
            <span class="font-mono text-xs text-ink-muted">
              UNIFIED · ISOLATED · REALTIME
            </span>
          </div>

          <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
            <article
              v-for="pillar in platformPillars"
              :key="pillar.index"
              class="grid gap-3 rounded-2xl border border-line/85 bg-surface/75 p-5 backdrop-blur-sm"
            >
              <div class="flex items-center justify-between gap-2">
                <span
                  class="inline-flex items-center gap-2 font-mono text-xs font-semibold"
                  :class="pillar.accentTextClass"
                >
                  <span
                    class="size-2 rounded-full"
                    :class="pillar.dotClass"
                    aria-hidden="true"
                  />
                  <span>{{ pillar.index }}</span>
                </span>
                <component
                  :is="pillar.icon"
                  class="size-4 text-ink-muted"
                  aria-hidden="true"
                />
              </div>
              <div class="grid gap-1">
                <h3 class="m-0 text-sm font-semibold tracking-tight text-ink">
                  {{ pillar.title }}
                </h3>
                <p class="m-0 text-xs leading-relaxed text-ink-muted">
                  {{ pillar.description }}
                </p>
              </div>
            </article>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowUpRight,
  Cpu,
  KeyRound,
  Layers,
  LogIn,
  Radio,
  ShieldCheck,
  Sparkles,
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
    return '统一工作台门户 · 访客视图'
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
  if (!name) return 'WS'
  return name.slice(0, 2).toUpperCase()
})

const sessionHeading = computed(() => {
  return authStore.isAuthenticated
    ? `你好，${authStore.principal?.username || '用户'}`
    : '登录后解锁完整工作区'
})

const sessionFooterNote = computed(() => {
  return authStore.isAuthenticated
    ? '权限与工作区入口已与当前凭证实时同步'
    : '当前为公开门户视图，认证后自动加载权限上下文'
})

const previewScopes = computed(() => {
  return (authStore.principal?.scopes ?? []).slice(0, 3)
})

const extraScopeCount = computed(() => {
  const total = authStore.principal?.scopes.length ?? 0
  return Math.max(0, total - 3)
})

const sessionMetrics = computed(() => {
  const principal = authStore.principal

  return [
    {
      label: '当前用户',
      code: 'PRINCIPAL',
      value: principal?.username || 'Guest',
    },
    {
      label: '鉴权状态',
      code: 'AUTH',
      value:
        authStore.status === AuthSessionStatus.Authenticated
          ? 'Ready · 已就绪'
          : 'Waiting · 待认证',
    },
    {
      label: '角色身份',
      code: 'ROLES',
      value: principal?.roles.join(' / ') || '暂无角色',
    },
    {
      label: '权限范围',
      code: 'SCOPES',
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
        description: '验证身份凭证并自动恢复你上次访问的工作区与权限状态。',
        tag: '身份认证',
        to: LOGIN_ROUTE,
        icon: LogIn,
        toneVar: 'var(--ui-accent)',
        iconBadgeClass: 'border-accent/25 bg-accent-soft text-accent',
        tagClass: 'border-accent/20 bg-accent-soft/75 text-accent',
      },
      {
        title: '创建账号',
        description: '注册新的平台账号，完成后自动建立安全会话并进入个人中心。',
        tag: '快速启程',
        to: REGISTER_ROUTE,
        icon: UserPlus,
        toneVar: 'var(--ui-tech-iris)',
        iconBadgeClass: 'border-tech-iris/25 bg-tech-iris-soft text-tech-iris',
        tagClass: 'border-tech-iris/20 bg-tech-iris-soft/75 text-tech-iris',
      },
    ]
  }

  return [
    ...(canOpenCodex.value
      ? [
          {
            title: 'Codex Remote',
            description:
              '连接远程开发主机、浏览仓库工作树并实时协同执行代码任务。',
            tag: '远程工作台',
            to: CODEX_TASKS_ROUTE,
            icon: TerminalSquare,
            toneVar: 'var(--ui-accent)',
            iconBadgeClass: 'border-accent/25 bg-accent-soft text-accent',
            tagClass: 'border-accent/20 bg-accent-soft/75 text-accent',
          },
        ]
      : []),
    {
      title: '个人中心',
      description: '查看当前账号主体标识、角色绑定与生效授权 Scope 清单。',
      tag: '账号与权限',
      to: ACCOUNT_ROUTE,
      icon: UserRound,
      toneVar: 'var(--ui-tech-iris)',
      iconBadgeClass: 'border-tech-iris/25 bg-tech-iris-soft text-tech-iris',
      tagClass: 'border-tech-iris/20 bg-tech-iris-soft/75 text-tech-iris',
    },
    ...(authStore.isAdmin
      ? [
          {
            title: '后台管理',
            description: '集中治理身份角色权限、业务审计流水与系统运行观测。',
            tag: '系统治理',
            to: ADMIN_ROUTE_PREFIX,
            icon: ShieldCheck,
            toneVar: 'var(--ui-tech-jade)',
            iconBadgeClass:
              'border-tech-jade/25 bg-tech-jade-soft text-tech-jade',
            tagClass: 'border-tech-jade/20 bg-tech-jade-soft/75 text-tech-jade',
          },
        ]
      : []),
  ]
})

const platformPillars = [
  {
    index: '01 · REALTIME',
    title: '低延迟远程协同引擎',
    description:
      '通过加密实时事件流直连授权主机，支持长会话恢复、审批确认与代码变更审阅。',
    icon: Radio,
    dotClass: 'bg-accent',
    accentTextClass: 'text-accent',
  },
  {
    index: '02 · IDENTITY',
    title: '细粒度零信任权限边界',
    description:
      '短期内存令牌配合安全刷新通道，按角色与最小 Scope 动态裁剪每个工作区能力。',
    icon: KeyRound,
    dotClass: 'bg-tech-iris',
    accentTextClass: 'text-tech-iris',
  },
  {
    index: '03 · SURFACE',
    title: '精密一体化交互体验',
    description:
      '门户、个人主页与治理界面遵循统一光学与排版语言，明暗主题与移动端流畅适配。',
    icon: Sparkles,
    dotClass: 'bg-tech-jade',
    accentTextClass: 'text-tech-jade',
  },
]

const handlePrimaryAction = async () => {
  if (!authStore.isAuthenticated) {
    await navigateTo(LOGIN_ROUTE)
    return
  }
  await navigateTo(canOpenCodex.value ? CODEX_TASKS_ROUTE : ACCOUNT_ROUTE)
}
</script>
