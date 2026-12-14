<template>
  <div class="relative min-h-screen overflow-x-clip">
    <PortalParticleField ref="particleField" :paused="particlesPaused" />

    <div class="relative z-10 flex min-h-screen flex-col">
      <HomeTopNav />

      <main
        class="flex flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6 lg:py-16"
      >
        <div
          class="mx-auto grid w-full max-w-4xl justify-items-center gap-10 text-center sm:gap-12"
        >
          <!-- 极简主标题区 -->
          <section class="grid justify-items-center gap-5">
            <span
              class="inline-flex items-center gap-2 rounded-full border border-line bg-surface/82 px-3.5 py-1.5 text-xs font-medium text-ink shadow-[0_2px_12px_rgb(18_17_20/0.04)] backdrop-blur-xl"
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
              <span class="font-mono text-[0.7rem] tracking-widest uppercase">
                {{
                  authStore.isAuthenticated
                    ? 'WORKSPACE ONLINE'
                    : 'WORKSPACE PORTAL'
                }}
              </span>
            </span>

            <h1
              class="portal-headline-metal m-0 text-[2.65rem] font-bold leading-[1.06] tracking-[-0.04em] sm:text-[3.75rem]"
            >
              首页工作台
            </h1>

            <p
              class="m-0 max-w-lg text-[0.975rem] leading-7 text-ink-muted sm:text-[1.025rem]"
            >
              {{ heroSubtitle }}
            </p>
          </section>

          <!-- 唯一功能入口坞：无重复按钮，每项能力仅保留一处精准直达 -->
          <section
            class="grid w-full gap-4"
            :class="entryGridClass"
            aria-label="工作区入口"
          >
            <NuxtLink
              v-for="entry in workspaceEntries"
              :key="entry.to"
              :to="entry.to"
              :style="{ '--card-tone': entry.toneVar }"
              class="portal-card-prism portal-workspace-card group flex min-h-42 min-w-0 flex-col justify-between gap-6 rounded-2xl border border-line/90 bg-surface/84 p-6 text-left no-underline shadow-card backdrop-blur-xl transition-[border-color,box-shadow,transform,background-color] duration-200 hover:-translate-y-1 hover:border-line-strong hover:bg-elevated/95 hover:shadow-pop"
              @pointermove="handleCardPointerMove"
            >
              <div class="relative flex items-start justify-between gap-3">
                <span
                  class="grid size-12 shrink-0 place-items-center rounded-xl border transition-transform duration-200 group-hover:scale-105"
                  :class="entry.iconBadgeClass"
                  aria-hidden="true"
                >
                  <component :is="entry.icon" class="size-5.5" />
                </span>
                <span class="inline-flex items-center gap-2">
                  <span
                    class="rounded-full border px-2.5 py-0.5 font-mono text-[0.6875rem] font-medium"
                    :class="entry.tagClass"
                  >
                    {{ entry.tag }}
                  </span>
                  <ArrowUpRight
                    class="size-4 shrink-0 text-ink-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                    aria-hidden="true"
                  />
                </span>
              </div>

              <div class="relative grid min-w-0 gap-1.5">
                <strong
                  class="truncate text-lg font-semibold tracking-tight text-ink"
                >
                  {{ entry.title }}
                </strong>
                <span class="text-sm leading-relaxed text-ink-muted">
                  {{ entry.description }}
                </span>
              </div>
            </NuxtLink>
          </section>
        </div>
      </main>

      <!-- 底部轻盈粒子互动控制条 -->
      <footer class="px-4 pb-6 sm:px-6">
        <div
          class="mx-auto flex w-fit flex-wrap items-center justify-center gap-2 rounded-full border border-line/85 bg-surface/78 px-3.5 py-1.5 text-xs text-ink-muted shadow-[0_2px_12px_rgb(18_17_20/0.04)] backdrop-blur-xl"
        >
          <span class="max-sm:hidden">移动光标或轻点空白处，与光粒互动</span>
          <span class="h-3 w-px bg-line max-sm:hidden" aria-hidden="true" />
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted"
            @click="triggerAmbientWave"
          >
            <Sparkles class="size-3.5 text-accent" aria-hidden="true" />
            <span>光波涟漪</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
            :aria-pressed="particlesPaused"
            @click="particlesPaused = !particlesPaused"
          >
            <Play v-if="particlesPaused" class="size-3" aria-hidden="true" />
            <Pause v-else class="size-3" aria-hidden="true" />
            <span>{{ particlesPaused ? '恢复动效' : '静默模式' }}</span>
          </button>
        </div>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowUpRight,
  LogIn,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  UserPlus,
  UserRound,
} from '@lucide/vue'
import { AuthScope } from '~/types/auth'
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
const particlesPaused = ref(false)
const particleField = ref<{ pulseCenter: () => void } | null>(null)

const canOpenCodex = computed(
  () =>
    Boolean(runtimeConfig.public.codexFeatureEnabled) &&
    authStore.isAuthenticated &&
    authStore.canScope(AuthScope.CodexRead),
)

const heroSubtitle = computed(() => {
  return authStore.isAuthenticated
    ? '选择目标工作区，即刻开始高效协同。'
    : '简约而精密的数字工作空间，登录后开启完整能力。'
})

const workspaceEntries = computed(() => {
  if (!authStore.isAuthenticated) {
    return [
      {
        title: '登录账号',
        description: '验证身份并恢复你的远程工作区与权限会话。',
        tag: 'SIGN IN',
        to: LOGIN_ROUTE,
        icon: LogIn,
        toneVar: 'var(--ui-accent)',
        iconBadgeClass: 'border-accent/25 bg-accent-soft text-accent',
        tagClass: 'border-accent/20 bg-accent-soft/75 text-accent',
      },
      {
        title: '创建账号',
        description: '注册新的平台身份，完成后自动建立安全会话。',
        tag: 'SIGN UP',
        to: REGISTER_ROUTE,
        icon: UserPlus,
        toneVar: 'var(--ui-tech-iris)',
        iconBadgeClass: 'border-tech-iris/25 bg-tech-iris-soft text-tech-iris',
        tagClass: 'border-tech-iris/20 bg-tech-iris-soft/75 text-tech-iris',
      },
    ]
  }

  const entries = [
    ...(canOpenCodex.value
      ? [
          {
            title: 'Codex Remote',
            description: '连接授权主机，实时协同执行代码会话与差异审阅。',
            tag: 'REMOTE',
            to: CODEX_TASKS_ROUTE,
            icon: TerminalSquare,
            toneVar: 'var(--ui-accent)',
            iconBadgeClass: 'border-accent/25 bg-accent-soft text-accent',
            tagClass: 'border-accent/20 bg-accent-soft/75 text-accent',
          },
        ]
      : []),
    ...(authStore.isAdmin
      ? [
          {
            title: '后台管理',
            description: '治理身份角色权限、业务审计事件与系统观测状态。',
            tag: 'CONTROL',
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

  // 当已登录账号暂无工作区扩展权限时，保留个人中心作为唯一主入口，避免空舞台
  if (entries.length === 0) {
    return [
      {
        title: '个人中心',
        description: '查看当前账号身份信息与可用权限上下文。',
        tag: 'ACCOUNT',
        to: ACCOUNT_ROUTE,
        icon: UserRound,
        toneVar: 'var(--ui-tech-iris)',
        iconBadgeClass: 'border-tech-iris/25 bg-tech-iris-soft text-tech-iris',
        tagClass: 'border-tech-iris/20 bg-tech-iris-soft/75 text-tech-iris',
      },
    ]
  }

  return entries
})

const entryGridClass = computed(() => {
  const count = workspaceEntries.value.length
  if (count === 1) return 'max-w-lg grid-cols-1'
  if (count === 2) return 'max-w-3xl grid-cols-1 sm:grid-cols-2'
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
})

const handleCardPointerMove = (event: PointerEvent) => {
  const target = event.currentTarget as HTMLElement | null
  if (!target) return
  const rect = target.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100
  const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100
  target.style.setProperty('--mx', `${x.toFixed(1)}%`)
  target.style.setProperty('--my', `${y.toFixed(1)}%`)
}

const triggerAmbientWave = () => {
  if (particlesPaused.value) {
    particlesPaused.value = false
  }
  particleField.value?.pulseCenter()
}
</script>
