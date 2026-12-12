<template>
  <div
    v-if="visible"
    class="pointer-events-none fixed left-1/2 top-[max(.75rem,env(safe-area-inset-top))] z-50 w-fit max-w-[min(92vw,42rem)] -translate-x-1/2 break-words rounded-md border border-warning/25 bg-warning-soft px-4 py-2.5 text-center text-sm text-warning shadow-pop"
    role="status"
  >
    {{ message }}
  </div>
</template>

<script setup lang="ts">
import { CodexRealtimeConnectionStatus } from '~/types/codex-realtime'

const props = defineProps<{
  historyStatus?: 'idle' | 'loading' | 'ready' | 'failed'
  status: CodexRealtimeConnectionStatus
  reconnectAttempt?: number
  error?: string | null
  lastClose?: {
    code: number
    wasClean: boolean
    reason: string | null
    occurredAt: number
    durationMs: number | null
  } | null
}>()

const slowConnection = ref(false)
watch(
  () => props.status,
  (status, _, onCleanup) => {
    slowConnection.value = false
    if (status !== CodexRealtimeConnectionStatus.Connecting) return
    const timer = setTimeout(() => {
      slowConnection.value = true
    }, 1500)
    onCleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)

const visible = computed(() => {
  if (props.historyStatus === 'failed') return true
  if (props.status === CodexRealtimeConnectionStatus.Connected) return false
  if (props.status === CodexRealtimeConnectionStatus.Idle)
    return Boolean(props.error)
  return (
    props.status !== CodexRealtimeConnectionStatus.Connecting ||
    Boolean(props.error) ||
    slowConnection.value
  )
})

const message = computed(() => {
  if (
    props.status === CodexRealtimeConnectionStatus.Connected &&
    props.historyStatus === 'failed'
  )
    return '连接已恢复，历史加载失败；可重新打开任务重试。'
  if (props.error) return props.error
  if (props.status === CodexRealtimeConnectionStatus.Offline) {
    return '浏览器网络已断开；联网后自动恢复实时服务。电脑执行状态以主机状态为准。'
  }
  if (props.status === CodexRealtimeConnectionStatus.Incompatible) {
    return '实时协议不兼容，请刷新客户端或检查服务端版本。'
  }
  if (props.status === CodexRealtimeConnectionStatus.Reconnecting) {
    const close = props.lastClose
    return close
      ? `正在重新连接实时服务（第 ${props.reconnectAttempt ?? 1} 次，连接代码 ${close.code}）…`
      : `正在重新连接实时服务（第 ${props.reconnectAttempt ?? 1} 次）…`
  }
  if (props.status === CodexRealtimeConnectionStatus.Resyncing) {
    return '连接已恢复，正在同步任务和待审批状态。'
  }
  if (props.status === CodexRealtimeConnectionStatus.AuthBlocked) {
    return '登录状态已失效，请重新登录。'
  }
  return '正在连接实时服务…'
})
</script>
