import { buildCodexTasksRoute } from '~/types/routes'

/** Both navigation surfaces enter the draft page. Only that page transfers a completed creation. */
export const useCodexTaskNavigation = () => {
  const session = useCodexSessionStore()
  const canCreate = computed(() => !session.createThreadBlockReason)
  const taskRouteFilters = () => ({
    searchTerm: session.threadSearchTerm || undefined,
    archived: session.showArchivedThreads,
  })

  const createConversation = async () => {
    const hostId = session.selectedHostId
    const workspaceId = session.selectedWorkspaceId
    if (!hostId || !workspaceId || !canCreate.value || session.creatingThread)
      return
    const destination = buildCodexTasksRoute({
      hostId,
      workspaceId,
      ...taskRouteFilters(),
      compose: true,
    })
    // The store retains the request identity and exposes the error to the draft page.
    void session
      .startUnifiedThreadCreation({ hostId, workspaceId })
      .catch(() => undefined)
    await navigateTo(destination)
  }

  return { canCreate, createConversation, taskRouteFilters }
}
