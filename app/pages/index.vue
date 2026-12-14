<template>
  <div class="home-stage relative min-h-screen overflow-x-clip">
    <PortalParticleField
      ref="particleField"
      :paused="particlesPaused"
      :anchor="orbAnchor"
    />
    <div class="home-veil" aria-hidden="true" />

    <div class="relative z-10 flex min-h-screen flex-col">
      <HomeTopNav hide-guest-login />

      <main class="flex flex-1 items-center px-4 py-8 sm:px-6 lg:px-10">
        <div
          class="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-6"
        >
          <!-- 左侧：标题排版与唯一工作区入口 -->
          <div
            class="order-2 flex flex-col items-start gap-8 text-left lg:order-1 lg:col-span-5"
          >
            <section class="grid justify-items-start gap-5 sm:gap-6">
              <span class="home-rise home-eyebrow" style="--d: 100ms">
                <span class="relative flex size-1.5" aria-hidden="true">
                  <span
                    class="absolute inline-flex size-full animate-ping rounded-full opacity-60"
                    :class="statusDotClass"
                  />
                  <span
                    class="relative inline-flex size-1.5 rounded-full"
                    :class="statusDotClass"
                  />
                </span>
                <span>{{ statusLabel }}</span>
                <template v-if="clockLabel">
                  <span class="h-2.5 w-px bg-line-strong" aria-hidden="true" />
                  <span class="tabular-nums text-ink-muted">{{
                    clockLabel
                  }}</span>
                </template>
              </span>

              <h1
                class="home-rise home-headline m-0 text-[2.85rem] leading-[1.03] font-semibold tracking-[-0.045em] sm:text-[4rem] xl:text-[4.65rem]"
                style="--d: 200ms"
              >
                首页工作台
              </h1>

              <p
                class="home-rise m-0 max-w-md text-[0.95rem] leading-7 text-ink-muted sm:text-[1.02rem]"
                style="--d: 310ms"
              >
                {{ heroSubtitle }}
              </p>

              <div
                class="home-rise home-rule"
                style="--d: 390ms"
                aria-hidden="true"
              />
            </section>

            <nav class="grid w-full max-w-md gap-3.5" aria-label="工作区入口">
              <NuxtLink
                v-for="(entry, index) in workspaceEntries"
                :key="entry.to"
                :to="entry.to"
                :style="{
                  '--tone': entry.tone,
                  '--d': `${460 + index * 110}ms`,
                }"
                class="home-rise home-tile group"
                @pointermove="handleTilePointerMove"
                @pointerleave="handleTilePointerLeave"
              >
                <span class="home-tile__icon" aria-hidden="true">
                  <component :is="entry.icon" class="size-5" />
                </span>

                <span class="grid min-w-0 flex-1 gap-1 text-left">
                  <span class="flex items-center gap-2">
                    <strong
                      class="truncate text-[1.02rem] font-semibold tracking-tight text-ink"
                    >
                      {{ entry.title }}
                    </strong>
                    <kbd class="home-tile__kbd max-sm:hidden">{{
                      index + 1
                    }}</kbd>
                  </span>
                  <span class="truncate text-[0.8125rem] text-ink-muted">
                    {{ entry.description }}
                  </span>
                </span>

                <span class="home-tile__arrow" aria-hidden="true">
                  <ArrowUpRight class="size-4" />
                </span>
              </NuxtLink>
            </nav>
          </div>

          <!-- 右侧：WebGL 4 万光粒行星与分层星环专属视口锚点 -->
          <div
            ref="orbAnchor"
            class="pointer-events-none order-1 h-64 w-full sm:h-80 lg:order-2 lg:col-span-7 lg:h-[min(70vh,620px)]"
            aria-hidden="true"
          />
        </div>
      </main>

      <footer class="home-rise px-4 pb-6 sm:px-6 lg:px-10" style="--d: 720ms">
        <div
          class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 font-mono text-[0.6875rem] tracking-[0.14em] text-ink-muted uppercase"
        >
          <span class="max-sm:hidden">移动光标扰动磁场 · 轻点激发星环脉冲</span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 tracking-[0.14em] uppercase transition-colors hover:bg-surface-muted/70 hover:text-ink focus-visible:text-ink"
              @click="triggerOrbPulse"
            >
              <Sparkles class="size-3 text-accent" aria-hidden="true" />
              <span>星环脉冲</span>
            </button>
            <span class="h-3 w-px bg-line-strong" aria-hidden="true" />
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 tracking-[0.14em] uppercase transition-colors hover:bg-surface-muted/70 hover:text-ink focus-visible:text-ink"
              :aria-pressed="particlesPaused"
              :title="particlesPaused ? '恢复动效' : '静默模式'"
              @click="particlesPaused = !particlesPaused"
            >
              <Play v-if="particlesPaused" class="size-3" aria-hidden="true" />
              <Pause v-else class="size-3" aria-hidden="true" />
              <span>{{ particlesPaused ? '恢复动效' : '静默模式' }}</span>
            </button>
          </div>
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
const orbAnchor = ref<HTMLElement | null>(null)
const clockLabel = ref('')

const canOpenCodex = computed(
  () =>
    Boolean(runtimeConfig.public.codexFeatureEnabled) &&
    authStore.isAuthenticated &&
    authStore.canScope(AuthScope.CodexRead),
)

const statusLabel = computed(() =>
  authStore.isAuthenticated ? 'Workspace Online' : 'Workspace Portal',
)

const statusDotClass = computed(() =>
  authStore.isAuthenticated ? 'bg-tech-jade' : 'bg-accent',
)

const heroSubtitle = computed(() =>
  authStore.isAuthenticated
    ? '选择目标工作区，即刻继续你的协同与观测。'
    : '安静而精密的数字工作空间，登录后开启完整能力。',
)

interface WorkspaceEntry {
  title: string
  description: string
  to: string
  icon: typeof LogIn
  tone: string
}

const workspaceEntries = computed<WorkspaceEntry[]>(() => {
  if (!authStore.isAuthenticated) {
    return [
      {
        title: '登录账号',
        description: '恢复你的远程工作区与权限会话',
        to: LOGIN_ROUTE,
        icon: LogIn,
        tone: 'var(--ui-accent)',
      },
      {
        title: '创建账号',
        description: '注册新的平台身份',
        to: REGISTER_ROUTE,
        icon: UserPlus,
        tone: 'var(--ui-tech-iris)',
      },
    ]
  }

  const entries: WorkspaceEntry[] = []
  if (canOpenCodex.value) {
    entries.push({
      title: 'Codex Remote',
      description: '远程代码会话、审批与差异审阅',
      to: CODEX_TASKS_ROUTE,
      icon: TerminalSquare,
      tone: 'var(--ui-accent)',
    })
  }
  if (authStore.isAdmin) {
    entries.push({
      title: '后台管理',
      description: '身份权限、审计事件与系统观测',
      to: ADMIN_ROUTE_PREFIX,
      icon: ShieldCheck,
      tone: 'var(--ui-tech-jade)',
    })
  }

  // 无扩展工作区权限时，以个人中心作为唯一主入口，避免空舞台
  if (entries.length === 0) {
    entries.push({
      title: '个人中心',
      description: '账号身份与可用权限',
      to: ACCOUNT_ROUTE,
      icon: UserRound,
      tone: 'var(--ui-tech-iris)',
    })
  }

  return entries
})

const handleTilePointerMove = (event: PointerEvent) => {
  const target = event.currentTarget as HTMLElement | null
  if (!target) return
  const rect = target.getBoundingClientRect()
  target.style.setProperty('--mx', `${event.clientX - rect.left}px`)
  target.style.setProperty('--my', `${event.clientY - rect.top}px`)
}

const handleTilePointerLeave = (event: PointerEvent) => {
  const target = event.currentTarget as HTMLElement | null
  target?.style.removeProperty('--mx')
  target?.style.removeProperty('--my')
}

const triggerOrbPulse = () => {
  if (particlesPaused.value) {
    particlesPaused.value = false
  }
  particleField.value?.pulseCenter()
}

const updateClock = () => {
  clockLabel.value = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date())
}

const handleShortcut = (event: KeyboardEvent) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
  const target = event.target as HTMLElement | null
  if (
    target?.closest('input, textarea, select, [contenteditable="true"]') ||
    target?.closest('[role="menu"]')
  ) {
    return
  }
  const index = Number.parseInt(event.key, 10) - 1
  const entry = Number.isInteger(index) ? workspaceEntries.value[index] : null
  if (entry) {
    event.preventDefault()
    void navigateTo(entry.to)
  }
}

let clockTimer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  updateClock()
  clockTimer = setInterval(updateClock, 15_000)
  window.addEventListener('keydown', handleShortcut)
})

onBeforeUnmount(() => {
  if (clockTimer) clearInterval(clockTimer)
  window.removeEventListener('keydown', handleShortcut)
})
</script>

<style scoped>
/* —— 舞台遮罩：右侧焦点的柔和暗角 + 细腻胶片颗粒 —— */
.home-veil {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: radial-gradient(
    ellipse 82% 76% at 50% 34%,
    transparent 48%,
    color-mix(in srgb, var(--ui-canvas) 74%, transparent) 100%
  );
}

@media (min-width: 1024px) {
  .home-veil {
    background: radial-gradient(
      ellipse 72% 78% at 68% 50%,
      transparent 46%,
      color-mix(in srgb, var(--ui-canvas) 66%, transparent) 100%
    );
  }
}

.home-veil::after {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0.045;
  mix-blend-mode: multiply;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

:root[data-theme='dark'] .home-veil::after {
  opacity: 0.065;
  mix-blend-mode: screen;
}

/* —— 状态胶囊 —— */
.home-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.625rem;
  border: 1px solid color-mix(in srgb, var(--ui-line) 84%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--ui-surface) 68%, transparent);
  padding: 0.375rem 0.875rem;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 0.6875rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--ui-ink);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
}

/* —— 精细铜金分界线 —— */
.home-rule {
  height: 1px;
  width: 4.5rem;
  background: linear-gradient(
    90deg,
    var(--ui-accent),
    color-mix(in srgb, var(--ui-tech-iris) 65%, transparent) 55%,
    transparent
  );
}

/* —— 主标题：墨色基底上缓慢掠过的铜紫流光 —— */
.home-headline {
  background-image: linear-gradient(
    100deg,
    var(--ui-ink) 0%,
    var(--ui-ink) 38%,
    var(--ui-accent) 47%,
    var(--ui-tech-iris) 53%,
    var(--ui-ink) 62%,
    var(--ui-ink) 100%
  );
  background-size: 260% 100%;
  background-position: 100% 0;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation:
    home-rise 900ms cubic-bezier(0.16, 1, 0.3, 1) both,
    home-sheen 9s cubic-bezier(0.45, 0, 0.25, 1) 1.4s infinite;
  animation-delay: var(--d, 0ms), 1.4s;
}

@keyframes home-sheen {
  0% {
    background-position: 100% 0;
  }
  45%,
  100% {
    background-position: 0% 0;
  }
}

/* —— 入口磁贴：精密光学玻璃 + 追随光标的描边与内光 —— */
.home-tile {
  --mx: 50%;
  --my: -40%;
  position: relative;
  isolation: isolate;
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 1rem;
  overflow: hidden;
  border-radius: 1.125rem;
  border: 1px solid color-mix(in srgb, var(--ui-line) 88%, transparent);
  background: color-mix(in srgb, var(--ui-surface) 74%, transparent);
  padding: 1.05rem 1.15rem;
  text-decoration: none;
  box-shadow:
    0 1px 0 color-mix(in srgb, #fff 60%, transparent) inset,
    0 12px 32px -20px rgb(18 17 20 / 0.22);
  backdrop-filter: blur(20px) saturate(1.25);
  -webkit-backdrop-filter: blur(20px) saturate(1.25);
  transition:
    transform 420ms cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 420ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 240ms ease,
    background-color 240ms ease;
}

:root[data-theme='dark'] .home-tile {
  background: color-mix(in srgb, var(--ui-surface) 64%, transparent);
  box-shadow:
    0 1px 0 rgb(255 255 255 / 0.06) inset,
    0 18px 42px -22px rgb(0 0 0 / 0.82);
}

.home-tile::before,
.home-tile::after {
  content: '';
  position: absolute;
  pointer-events: none;
  opacity: 0;
  transition: opacity 320ms ease;
}

.home-tile::before {
  inset: 0;
  z-index: 1;
  border-radius: inherit;
  padding: 1px;
  background: radial-gradient(
    15rem circle at var(--mx) var(--my),
    var(--tone),
    transparent 62%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
}

.home-tile::after {
  inset: 0;
  z-index: -1;
  background: radial-gradient(
    20rem circle at var(--mx) var(--my),
    color-mix(in srgb, var(--tone) 13%, transparent),
    transparent 60%
  );
}

.home-tile:hover,
.home-tile:focus-visible {
  transform: translateY(-2px) translateX(2px);
  border-color: color-mix(in srgb, var(--tone) 26%, var(--ui-line));
  background: color-mix(in srgb, var(--ui-surface) 88%, transparent);
  box-shadow:
    0 1px 0 color-mix(in srgb, #fff 60%, transparent) inset,
    0 24px 48px -24px color-mix(in srgb, var(--tone) 45%, transparent);
}

:root[data-theme='dark'] .home-tile:hover,
:root[data-theme='dark'] .home-tile:focus-visible {
  background: color-mix(in srgb, var(--ui-surface) 78%, transparent);
}

.home-tile:hover::before,
.home-tile:hover::after,
.home-tile:focus-visible::before,
.home-tile:focus-visible::after {
  opacity: 1;
}

.home-tile:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--tone) 60%, transparent);
  outline-offset: 3px;
}

.home-tile__icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 0.875rem;
  color: var(--tone);
  border: 1px solid color-mix(in srgb, var(--tone) 24%, transparent);
  background:
    radial-gradient(
      circle at 30% 20%,
      color-mix(in srgb, var(--tone) 22%, transparent),
      transparent 70%
    ),
    color-mix(in srgb, var(--tone) 8%, var(--ui-surface));
  transition: transform 420ms cubic-bezier(0.16, 1, 0.3, 1);
}

.home-tile:hover .home-tile__icon {
  transform: scale(1.06) rotate(-4deg);
}

.home-tile__kbd {
  display: inline-grid;
  place-items: center;
  min-width: 1.15rem;
  height: 1.15rem;
  border-radius: 0.3rem;
  border: 1px solid var(--ui-line);
  background: color-mix(in srgb, var(--ui-surface-muted) 72%, transparent);
  padding-inline: 0.25rem;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 0.625rem;
  line-height: 1;
  color: var(--ui-ink-muted);
}

.home-tile__arrow {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  color: var(--ui-ink-muted);
  border: 1px solid transparent;
  transition:
    transform 420ms cubic-bezier(0.16, 1, 0.3, 1),
    color 240ms ease,
    background-color 240ms ease,
    border-color 240ms ease;
}

.home-tile:hover .home-tile__arrow {
  transform: translate(2px, -2px);
  color: var(--ui-ink);
  border-color: color-mix(in srgb, var(--tone) 25%, var(--ui-line));
  background: color-mix(in srgb, var(--tone) 9%, transparent);
}

/* —— 入场：逐层浮现 —— */
.home-rise {
  animation: home-rise 900ms cubic-bezier(0.16, 1, 0.3, 1) both;
  animation-delay: var(--d, 0ms);
}

@keyframes home-rise {
  from {
    opacity: 0;
    translate: 0 14px;
    filter: blur(6px);
  }
  to {
    opacity: 1;
    translate: none;
    filter: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-rise,
  .home-headline {
    animation: none;
  }

  .home-tile,
  .home-tile__icon,
  .home-tile__arrow {
    transition: none;
  }
}
</style>
