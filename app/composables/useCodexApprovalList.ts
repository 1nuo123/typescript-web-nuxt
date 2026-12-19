import { CodexRealtimeConnectionStatus } from '~/types/codex-realtime'

/** 同一审批列表在中心页和会话面板中使用相同的核对状态。 */
export const useCodexApprovalList = () => {
  const realtime = useCodexRealtimeStore()
  const approvals = useCodexApprovalsStore()
  const loadError = ref('')
  const syncIssue = computed(() => {
    switch (realtime.status) {
      case CodexRealtimeConnectionStatus.Offline:
        return '当前离线，无法确认最新审批'
      case CodexRealtimeConnectionStatus.AuthBlocked:
        return '请重新登录后核对审批'
      case CodexRealtimeConnectionStatus.Incompatible:
      case CodexRealtimeConnectionStatus.Error:
        return '实时连接异常，暂时无法确认最新审批'
      default:
        return ''
    }
  })
  const checking = computed(
    () =>
      approvals.loading ||
      !approvals.initialized ||
      realtime.status !== CodexRealtimeConnectionStatus.Connected,
  )
  const refreshApprovals = async (): Promise<void> => {
    loadError.value = ''
    try {
      await approvals.load()
    } catch (error) {
      loadError.value =
        error instanceof Error ? error.message : '无法获取待审批列表，请重试。'
    }
  }
  return { loadError, checking, syncIssue, refreshApprovals }
}
