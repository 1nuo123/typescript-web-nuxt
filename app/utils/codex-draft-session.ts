/** 当前标签页草稿的 sessionStorage 边界，正文永不进入跨标签或长期存储。 */

const CODEX_DRAFT_SESSION_PREFIX = 'codex:draft:v1'

export interface CodexDraftSessionScope {
  ownerSubjectId: string
  threadId: string
}

/** Thread IDs are scoped to their upstream host. Include the principal and
 * project in the in-memory key, even if the UI store survives a route change. */
export const codexConversationDraftKey = (
  owner: string,
  host: string,
  workspace: string,
  thread: string,
): string => JSON.stringify([owner, host, workspace, thread])

export const getCodexDraftStorage = (): Storage | null => {
  try {
    return import.meta.client ? window.sessionStorage : null
  } catch {
    return null
  }
}

const encodeKeySegment = (value: string): string => encodeURIComponent(value)

export const buildCodexDraftSessionKey = (
  scope: CodexDraftSessionScope,
): string =>
  [
    CODEX_DRAFT_SESSION_PREFIX,
    encodeKeySegment(scope.ownerSubjectId),
    encodeKeySegment(scope.threadId),
  ].join(':')

export const readCodexDraftSession = (
  storage: Storage | null,
  scope: CodexDraftSessionScope,
): string | null => {
  try {
    const value = storage?.getItem(buildCodexDraftSessionKey(scope))
    return value && value.trim() ? value : null
  } catch {
    return null
  }
}

export const writeCodexDraftSession = (
  storage: Storage | null,
  scope: CodexDraftSessionScope,
  draft: string,
): void => {
  const key = buildCodexDraftSessionKey(scope)
  try {
    if (draft) storage?.setItem(key, draft)
    else storage?.removeItem(key)
  } catch {
    // Blocked or full session storage must not interrupt editing or sending.
    // The in-memory UI store retains the draft for this session.
  }
}
