<template>
  <div
    v-if="visible"
    class="codex-connection-bar border-b px-3 py-1.5 text-xs"
    :class="barToneClass"
    :role="isUrgent ? 'alert' : 'status'"
    aria-live="polite"
  >
    <div
      class="mx-auto flex min-w-0 max-w-5xl flex-wrap items-center justify-between gap-2"
    >
      <div class="flex min-w-0 items-center gap-2">
        <LoaderCircle
          v-if="isSpinning"
          class="size-3.5 shrink-0 animate-spin"
          aria-hidden="true"
        />
        <WifiOff
          v-else-if="isOffline"
          class="size-3.5 shrink-0"
          aria-hidden="true"
        />
        <AlertTriangle v-else class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 break-words font-medium">{{
          primaryMessage
        }}</span>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <button
          v-if="showHistoryRetry"
          type="button"
          class="inline-flex min-h-7 items-center gap-1 rounded-md border border-current/25 bg-surface/75 px-2.5 py-0.5 text-xs font-medium text-ink hover:bg-surface"
          @click="$emit('retry-history')"
        >
          <RefreshCw class="size-3" aria-hidden="true" />
          重新加载历史
        </button>
        <button
          v-if="diagnosticText"
          type="button"
          class="inline-flex min-h-7 items-center rounded-md px-2 py-0.5 text-xs underline-offset-2 hover:underline"
          :aria-expanded="detailsOpen"
          @click="detailsOpen = !detailsOpen"
        >
          {{ detailsOpen ? '收起详情' : '连接详情' }}
        </button>
      </div>
    </div>
    <p
      v-if="detailsOpen && diagnosticText"
      class="mx-auto mt-1 mb-0 max-w-5xl break-all font-mono text-[0.6875rem] opacity-85"
    >
      {{ diagnosticText }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { AlertTriangle, LoaderCircle, RefreshCw, WifiOff } from '@lucide/vue'
import { CodexHostStatus, type CodexHost } from '~/types/codex-host'
import { CodexRealtimeConnectionStatus } from '~/types/codex-realtime'

const props = defineProps<{
  historyStatus?: 'idle' | 'loading' | 'ready' | 'failed'
  status: CodexRealtimeConnectionStatus
  reconnectAttempt?: number
  error?: string | null
  host?: CodexHost | null
  lastClose?: {
    code: number
    wasClean: boolean
    reason: string | null
    occurredAt: number
    durationMs: number | null
  } | null
}>()

defineEmits<{
  'retry-history': []
}>()

const detailsOpen = ref(false)
const slowConnection = ref(false)
const slowResync = ref(false)

// C02: 短暂的连接/同步不抢占顶栏版面，持续超过阈值才占用独立状态行
watch(
  () => props.status,
  (status, _, onCleanup) => {
    detailsOpen.value = false
    slowConnection.value = false
    slowResync.value = false
    if (status === CodexRealtimeConnectionStatus.Connecting) {
      const timer = setTimeout(() => {
        slowConnection.value = true
      }, 2500)
      onCleanup(() => clearTimeout(timer))
      return
    }
    if (status === CodexRealtimeConnectionStatus.Resyncing) {
      const timer = setTimeout(() => {
        slowResync.value = true
      }, 2500)
      onCleanup(() => clearTimeout(timer))
    }
  },
  { immediate: true },
)

const showHistoryRetry = computed(
  () =>
    props.status === CodexRealtimeConnectionStatus.Connected &&
    props.historyStatus === 'failed' &&
    props.host?.status !== CodexHostStatus.Offline,
)

const isOffline = computed(
  () => props.status === CodexRealtimeConnectionStatus.Offline,
)

const isHostOffline = computed(
  () =>
    props.status === CodexRealtimeConnectionStatus.Connected &&
    Boolean(props.host) &&
    props.host?.status === CodexHostStatus.Offline,
)

const isSpinning = computed(
  () =>
    props.status === CodexRealtimeConnectionStatus.Connecting ||
    props.status === CodexRealtimeConnectionStatus.Reconnecting ||
    props.status === CodexRealtimeConnectionStatus.Resyncing,
)

const visible = computed(() => {
  if (showHistoryRetry.value) return true
  if (props.status === CodexRealtimeConnectionStatus.Connected) {
    return isHostOffline.value
  }
  if (props.status === CodexRealtimeConnectionStatus.Idle) {
    return Boolean(props.error)
  }
  if (props.status === CodexRealtimeConnectionStatus.Connecting) {
    return Boolean(props.error) || slowConnection.value
  }
  if (props.status === CodexRealtimeConnectionStatus.Resyncing) {
    return Boolean(props.error) || slowResync.value
  }
  return true
})

const isUrgent = computed(
  () =>
    props.status === CodexRealtimeConnectionStatus.AuthBlocked ||
    props.status === CodexRealtimeConnectionStatus.Incompatible ||
    showHistoryRetry.value,
)

const barToneClass = computed(() => {
  if (isUrgent.value) {
    return 'border-danger/25 bg-danger-soft text-danger'
  }
  if (isHostOffline.value) {
    return 'border-line bg-surface-muted text-ink'
  }
  return 'border-warning/25 bg-warning-soft text-warning'
})

const primaryMessage = computed(() => {
  if (showHistoryRetry.value) {
    return '连接已恢复，但会话历史读取失败，可重试加载。'
  }
  if (isHostOffline.value) {
    const hostName = props.host?.display_name || '当前电脑'
    if (props.host?.connected)
      return `${hostName} 已连接，执行尚未就绪，可以继续编辑草稿。`
    return `${hostName} 当前离线，可继续阅读和编辑草稿，恢复在线后可发送。`
  }
  if (props.status === CodexRealtimeConnectionStatus.Offline) {
    return '浏览器网络已断开；联网后将先核对状态再恢复操作，草稿已保留。'
  }
  if (props.status === CodexRealtimeConnectionStatus.Incompatible) {
    return '实时协议不兼容，请刷新页面或更新连接助手。'
  }
  if (props.status === CodexRealtimeConnectionStatus.Reconnecting) {
    return '浏览器正在重连实时服务，重连后将核对消息与待审批状态。'
  }
  if (props.status === CodexRealtimeConnectionStatus.Resyncing) {
    return '连接已恢复，正在核对任务和待审批状态…'
  }
  if (props.status === CodexRealtimeConnectionStatus.AuthBlocked) {
    return '登录状态已失效，请重新登录后继续。'
  }
  return props.error || '正在建立实时连接…'
})

const diagnosticText = computed(() => {
  const parts: string[] = []
  if (props.error && props.error !== primaryMessage.value)
    parts.push(props.error)
  if (props.reconnectAttempt && props.reconnectAttempt > 0) {
    parts.push(`重试次数：${props.reconnectAttempt}`)
  }
  if (props.lastClose) {
    parts.push(`断开代码：${props.lastClose.code}`)
    if (props.lastClose.reason) {
      parts.push(`原因：${props.lastClose.reason}`)
    }
  }
  return parts.join(' · ')
})
</script>
