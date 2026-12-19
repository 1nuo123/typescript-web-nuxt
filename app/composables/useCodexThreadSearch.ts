import { buildCodexTasksRoute } from '~/types/routes'

/** Keep an unsent search separate from the query in the URL. */
export const useCodexThreadSearch = () => {
  const session = useCodexSessionStore()
  const route = useRoute()
  const searchDraft = ref(session.threadSearchTerm)
  const composingSearch = ref(false)
  const hasUncommittedDraft = computed(
    () => searchDraft.value.trim() !== session.threadSearchTerm,
  )
  watch(
    () => session.threadSearchTerm,
    (term) => {
      searchDraft.value = term
    },
  )
  const onSearchEnter = (event: KeyboardEvent) => {
    if (composingSearch.value || event.isComposing || event.keyCode === 229)
      event.preventDefault()
  }
  const changeQuery = async (term: string, archived: boolean) => {
    await navigateTo(
      buildCodexTasksRoute({
        hostId: session.selectedHostId ?? undefined,
        workspaceId: session.selectedWorkspaceId ?? undefined,
        searchTerm: term.trim() || undefined,
        archived,
      }),
    )
  }
  const submitSearch = () => {
    if (composingSearch.value) return
    return changeQuery(searchDraft.value, session.showArchivedThreads)
  }
  const clearSearch = () => {
    searchDraft.value = ''
    return changeQuery('', session.showArchivedThreads)
  }
  const setArchived = (archived: boolean) => {
    if (archived === (route.query.archived === 'true')) return
    return changeQuery(session.threadSearchTerm, archived)
  }
  const onSearchInput = (event: Event) => {
    if (
      !composingSearch.value &&
      !(event.target as HTMLInputElement).value &&
      session.threadSearchTerm
    )
      void clearSearch()
  }
  return {
    searchDraft,
    composingSearch,
    hasUncommittedDraft,
    onSearchEnter,
    submitSearch,
    clearSearch,
    setArchived,
    onSearchInput,
  }
}
