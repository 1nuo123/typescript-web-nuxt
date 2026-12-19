import {
  CodexApprovalPolicy,
  CodexHostStatus,
  CodexSandboxMode,
} from '~/types/codex-host'
import {
  CodexDiffChangeKind,
  CodexDiffLineKind,
  type CodexCommandTimelineItem,
  type CodexDiffFile,
  type CodexDiffLine,
  CodexTimelineItemStatus,
} from '~/types/codex-item'
import {
  CodexThreadStatus,
  CodexThreadTitleSource,
  type CodexThread,
} from '~/types/codex-thread'
import { CodexTurnPhase } from '~/types/codex-turn'
import type { CodexWorkspaceExecutionPreferences } from '~/types/codex-workspace'

export interface CodexThreadFilterCriteria {
  hostId: string | null
  archived: boolean
  searchTerm: string
  workspaceId?: string | null
}

/**
 * F01: 桌面与手机共用的会话查询筛选。
 * 始终同时约束主机、归档状态、规范化标题及可选项目，绝不靠清空缓存消除串项。
 */
export const filterCodexThreads = (
  threads: readonly CodexThread[],
  criteria: CodexThreadFilterCriteria,
): CodexThread[] => {
  if (!criteria.hostId) return []
  const normalizedSearchTerm = criteria.searchTerm.trim().toLocaleLowerCase()
  return threads.filter((thread) => {
    if (thread.host_id !== criteria.hostId) return false
    if (thread.archived !== criteria.archived) return false
    if (criteria.workspaceId && thread.workspace_id !== criteria.workspaceId) {
      return false
    }
    if (!normalizedSearchTerm) return true
    return thread.display_name
      .toLocaleLowerCase()
      .includes(normalizedSearchTerm)
  })
}

export type CodexThreadStatusTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'

export type CodexThreadAttentionKey =
  | 'awaiting_approval'
  | 'failed'
  | 'unconfirmed'
  | 'interrupted'
  | 'running'
  | 'completed'
  | 'idle'
  | 'unsynced'
  | 'archived'

export interface CodexThreadStatusPresentation {
  key: CodexThreadAttentionKey
  label: string
  tone: CodexThreadStatusTone
  priority: number
  needsAttention: boolean
  isRunning: boolean
}

/** F02: 仅按明确运行态统计正在执行的会话，空闲与中断绝不计入运行数。 */
export const isCodexThreadRunning = (thread: CodexThread): boolean => {
  if (
    thread.archived ||
    thread.status === CodexThreadStatus.Archived ||
    thread.status === CodexThreadStatus.Failed ||
    thread.status === CodexThreadStatus.Interrupted
  )
    return false
  const phase = thread.turn_runtime?.phase
  if (phase)
    return [
      CodexTurnPhase.Submitted,
      CodexTurnPhase.Starting,
      CodexTurnPhase.Running,
    ].includes(phase)
  return (
    thread.status === CodexThreadStatus.Active || Boolean(thread.active_turn_id)
  )
}

/**
 * F05: 列表与页头共用的统一状态映射。
 * 优先级：等待审批 > 失败 > 状态待确认 > 已中断 > 执行中 > 已完成 > 空闲 > 尚未同步 > 已归档。
 * 空闲不推断为成功，未知状态不使用成功色。
 */
export const resolveCodexThreadStatus = (
  thread: CodexThread | null | undefined,
  pendingApprovalCount = 0,
): CodexThreadStatusPresentation => {
  if (!thread) {
    return {
      key: 'unsynced',
      label: '同步中',
      tone: 'neutral',
      priority: 8,
      needsAttention: false,
      isRunning: false,
    }
  }
  const phase = thread.turn_runtime?.phase
  if (pendingApprovalCount > 0 || phase === CodexTurnPhase.AwaitingApproval) {
    return {
      key: 'awaiting_approval',
      label:
        pendingApprovalCount > 1
          ? `等待审批 (${pendingApprovalCount})`
          : '等待审批',
      tone: 'warning',
      priority: 1,
      needsAttention: true,
      isRunning: false,
    }
  }
  if (
    thread.status === CodexThreadStatus.Failed ||
    phase === CodexTurnPhase.Failed
  ) {
    return {
      key: 'failed',
      label: '失败',
      tone: 'danger',
      priority: 2,
      needsAttention: true,
      isRunning: false,
    }
  }
  if (phase === CodexTurnPhase.Stalled) {
    return {
      key: 'unconfirmed',
      label: '状态待确认',
      tone: 'warning',
      priority: 3,
      needsAttention: true,
      isRunning: false,
    }
  }
  if (
    thread.status === CodexThreadStatus.Interrupted ||
    phase === CodexTurnPhase.Interrupted
  ) {
    return {
      key: 'interrupted',
      label: '已中断',
      tone: 'warning',
      priority: 4,
      needsAttention: false,
      isRunning: false,
    }
  }
  if (isCodexThreadRunning(thread)) {
    return {
      key: 'running',
      label:
        phase === CodexTurnPhase.Submitted || phase === CodexTurnPhase.Starting
          ? '正在准备'
          : '执行中',
      tone: 'primary',
      priority: 5,
      needsAttention: false,
      isRunning: true,
    }
  }
  if (thread.archived || thread.status === CodexThreadStatus.Archived) {
    return {
      key: 'archived',
      label: '已归档',
      tone: 'neutral',
      priority: 9,
      needsAttention: false,
      isRunning: false,
    }
  }
  if (phase === CodexTurnPhase.Completed) {
    return {
      key: 'completed',
      label: '已完成',
      tone: 'success',
      priority: 6,
      needsAttention: false,
      isRunning: false,
    }
  }
  if (thread.status === CodexThreadStatus.Idle) {
    return {
      key: 'idle',
      label: '空闲',
      tone: 'neutral',
      priority: 7,
      needsAttention: false,
      isRunning: false,
    }
  }
  return {
    key: 'unsynced',
    label: '尚未同步',
    tone: 'neutral',
    priority: 8,
    needsAttention: false,
    isRunning: false,
  }
}

export const formatCodexHostStatusLabel = (
  status: CodexHostStatus,
  connected?: boolean,
): string => {
  if (connected && status === CodexHostStatus.Offline) {
    return '已连接，执行未就绪'
  }
  const labels: Record<CodexHostStatus, string> = {
    [CodexHostStatus.Online]: '在线',
    [CodexHostStatus.Offline]: '离线',
    [CodexHostStatus.Enrolling]: '配对中',
    [CodexHostStatus.Incompatible]: '不兼容',
    [CodexHostStatus.Revoked]: '已撤销',
  }
  return labels[status] ?? status
}

/** F02: 明确表达范围、匹配条件及是否仅为已加载数量。 */
export const formatCodexThreadRangeSummary = (options: {
  archived: boolean
  searchTerm: string
  count: number
  hasMore: boolean
}): string => {
  const scope = options.archived ? '已归档' : '未归档'
  const query = options.searchTerm.trim()
  const countText = options.hasMore
    ? `已加载 ${options.count} 条`
    : `${options.count} 条`
  if (query) {
    return `在${scope}中匹配 ${countText}`
  }
  return `${scope} · ${options.hasMore ? `已加载 ${options.count} 条` : `已显示 ${options.count} 条`}`
}

export const codexStatusToneClass = (tone: CodexThreadStatusTone): string => {
  if (tone === 'warning') return 'font-medium text-warning'
  if (tone === 'danger') return 'font-medium text-danger'
  if (tone === 'primary') return 'font-medium text-accent'
  if (tone === 'success') return 'text-success'
  return 'text-ink-muted'
}

const relativeTimeFormatter = new Intl.RelativeTimeFormat('zh-CN', {
  numeric: 'auto',
})
const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
})

export const formatCodexRelativeTime = (timestamp: string): string => {
  const time = Date.parse(timestamp)
  if (!Number.isFinite(time)) return ''
  const minutes = Math.round((time - Date.now()) / 60_000)
  if (Math.abs(minutes) < 60)
    return relativeTimeFormatter.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relativeTimeFormatter.format(hours, 'hour')
  const days = Math.round(hours / 24)
  return Math.abs(days) < 7
    ? relativeTimeFormatter.format(days, 'day')
    : dateFormatter.format(time)
}

const localTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const formatLocalTime = (isoTimestamp: string): string | null => {
  const parsed = Date.parse(isoTimestamp)
  if (!Number.isFinite(parsed)) return null
  return localTimeFormatter.format(new Date(parsed))
}

export interface CodexFormattedThreadTitle {
  summary: string
  full: string
  isSummarized: boolean
}

/**
 * S03: 临时标题使用“新会话”加本地时间；仅对自动标题做展示摘要，
 * 保留用户手动重命名、完整可访问名称及原始搜索标题。
 */
export const formatCodexThreadTitle = (
  thread: Pick<CodexThread, 'display_name' | 'title_source' | 'created_at'>,
  maxLength = 42,
): CodexFormattedThreadTitle => {
  const raw = thread.display_name || ''
  if (
    thread.title_source === CodexThreadTitleSource.NewConversation ||
    !raw.trim()
  ) {
    const localTime = formatLocalTime(thread.created_at)
    const label = localTime ? `新会话 ${localTime}` : raw || '新会话'
    return { summary: label, full: label, isSummarized: false }
  }
  if (thread.title_source !== CodexThreadTitleSource.FirstUserMessage) {
    return { summary: raw, full: raw, isSummarized: false }
  }
  const normalized = raw.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLength) {
    return { summary: normalized, full: raw, isSummarized: false }
  }
  const firstClause = normalized.split(/[。！？!?\n]/, 1)[0]?.trim() ?? ''
  const candidate =
    firstClause.length >= 10 && firstClause.length <= maxLength
      ? firstClause
      : Array.from(normalized).slice(0, maxLength).join('').trimEnd()
  const summary =
    candidate.length < normalized.length ? `${candidate}…` : candidate
  return {
    summary,
    full: raw,
    isSummarized: summary !== normalized,
  }
}

export interface CodexPermissionPresentation {
  shortLabel: string
  fullLabel: string
  rawLabel: string
  confirmed: boolean
}

/** S04 & C03: 将底层沙箱与审批策略翻译为可读说明，缺少确认值时保守展示“配置待确认”。 */
export const formatCodexPermissionPresentation = (
  preferences: CodexWorkspaceExecutionPreferences | null | undefined,
): CodexPermissionPresentation => {
  const rawLabel = preferences
    ? `${preferences.sandbox_mode} / ${preferences.approval_policy}`
    : '未获取'
  if (
    !preferences ||
    preferences.error ||
    !['applied', 'next_turn'].includes(preferences.applied_state) ||
    !Object.values(CodexSandboxMode).includes(preferences.sandbox_mode) ||
    !Object.values(CodexApprovalPolicy).includes(preferences.approval_policy)
  ) {
    return {
      shortLabel: '配置待确认',
      fullLabel: '配置待确认，等待本机返回生效策略',
      rawLabel,
      confirmed: false,
    }
  }
  const access = {
    [CodexSandboxMode.ReadOnly]: '只读访问',
    [CodexSandboxMode.WorkspaceWrite]: '工作区写入',
    [CodexSandboxMode.DangerFullAccess]: '完全访问',
  }[preferences.sandbox_mode]
  const policy = {
    [CodexApprovalPolicy.Untrusted]: '不受信任的命令需要审批',
    [CodexApprovalPolicy.OnRequest]: '按需请求审批',
    [CodexApprovalPolicy.Never]: '普通命令无需审批',
  }[preferences.approval_policy]
  const next = preferences.applied_state === 'next_turn' ? '下一轮' : ''
  return {
    shortLabel: `${next}${access}`,
    fullLabel: `${next}${access}，${policy}`,
    rawLabel,
    confirmed: true,
  }
}

export const formatCodexRequestedPermissionLabel = (
  mode: 'inherit' | 'restricted' | 'full_access' | null | undefined,
): string => {
  if (mode === 'restricted') return '受限访问（命令需要审批）'
  if (mode === 'full_access') return '完全访问（普通命令无需审批）'
  return '继承本机项目配置'
}

export interface CodexFormattedDiffPath {
  fileName: string
  directory: string
  compactDirectory: string
  fullPath: string
}

/** V08: 文件名优先，长目录中间省略，完整路径可展开。 */
export const formatCodexDiffPath = (path: string): CodexFormattedDiffPath => {
  const normalized = path.replaceAll('\\', '/')
  const segments = normalized.split('/').filter(Boolean)
  const fileName = segments.at(-1) ?? normalized
  const dirSegments = segments.slice(0, -1)
  const directory = dirSegments.join('/')
  let compactDirectory = directory
  if (dirSegments.length > 3) {
    compactDirectory = `${dirSegments[0]}/…/${dirSegments.slice(-2).join('/')}`
  } else if (directory.length > 34 && dirSegments.length >= 2) {
    compactDirectory = `…/${dirSegments.at(-1)}`
  }
  return {
    fileName,
    directory,
    compactDirectory,
    fullPath: path,
  }
}

export const DIFF_CHANGE_KIND_LABELS: Readonly<
  Record<CodexDiffChangeKind, string>
> = {
  [CodexDiffChangeKind.Added]: '新增',
  [CodexDiffChangeKind.Deleted]: '删除',
  [CodexDiffChangeKind.Modified]: '修改',
  [CodexDiffChangeKind.Renamed]: '重命名',
}

export interface CodexDiffFileStats {
  additions: number
  deletions: number
  hasLineStats: boolean
  partial: boolean
}

/** V01: 仅根据实际存在的 diff 行统计增删数，截断或无行内容时不冒充净变更。 */
export const computeCodexDiffFileStats = (
  file: CodexDiffFile,
  snapshotTruncated = false,
): CodexDiffFileStats => {
  if (file.binary || file.large) {
    return {
      additions: 0,
      deletions: 0,
      hasLineStats: false,
      partial: Boolean(file.truncated || snapshotTruncated),
    }
  }
  let additions = 0
  let deletions = 0
  let lineCount = 0
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      lineCount += 1
      if (line.kind === CodexDiffLineKind.Addition) additions += 1
      else if (line.kind === CodexDiffLineKind.Deletion) deletions += 1
    }
  }
  return {
    additions,
    deletions,
    hasLineStats: lineCount > 0,
    partial: Boolean(file.truncated || snapshotTruncated),
  }
}

export interface CodexSplitDiffRow {
  left: CodexDiffLine | null
  right: CodexDiffLine | null
}

/** V08: 将同一 hunk 内连续删除与新增配对显示，保持原行号、文本与顺序一致。 */
export const pairCodexDiffHunkLines = (
  lines: readonly CodexDiffLine[],
): CodexSplitDiffRow[] => {
  const rows: CodexSplitDiffRow[] = []
  let index = 0
  while (index < lines.length) {
    const current = lines[index]
    if (!current) {
      index += 1
      continue
    }
    if (current.kind === CodexDiffLineKind.Context) {
      rows.push({ left: current, right: current })
      index += 1
      continue
    }
    const deletions: CodexDiffLine[] = []
    const additions: CodexDiffLine[] = []
    while (
      index < lines.length &&
      lines[index]?.kind === CodexDiffLineKind.Deletion
    ) {
      deletions.push(lines[index]!)
      index += 1
    }
    while (
      index < lines.length &&
      lines[index]?.kind === CodexDiffLineKind.Addition
    ) {
      additions.push(lines[index]!)
      index += 1
    }
    const maxLen = Math.max(deletions.length, additions.length)
    for (let pairIndex = 0; pairIndex < maxLen; pairIndex += 1) {
      rows.push({
        left: deletions[pairIndex] ?? null,
        right: additions[pairIndex] ?? null,
      })
    }
  }
  return rows
}

export interface CodexCommandSummary {
  itemId: string
  order: number
  shortTitle: string
  statusLabel: string
  failed: boolean
  running: boolean
  exitCode: number | null
}

const SHELL_WRAPPER_PREFIX =
  /^(?:(?:powershell(?:\.exe)?|pwsh(?:\.exe)?|cmd(?:\.exe)?|bash|sh|zsh)\s+(?:-[a-zA-Z]+\s+)*(?:-(?:c|lc|Command)\s+|\/[cC]\s+)?['"]?)/i

const stripShellWrapper = (raw: string): string => {
  let cleaned = raw.replace(/\s+/g, ' ').trim()
  cleaned = cleaned.replace(SHELL_WRAPPER_PREFIX, '')
  cleaned = cleaned.replace(/['"]$/, '').trim()
  // 去掉开头重复的 cd xxx && / ;
  cleaned = cleaned.replace(/^(?:cd|Set-Location)\s+[^;&|]+(?:&&|;)\s*/i, '')
  return cleaned.trim() || raw.replace(/\s+/g, ' ').trim()
}

const extractCommandBaseTitle = (rawCommand: string): string => {
  const cleaned = stripShellWrapper(rawCommand)
  if (!cleaned) return '命令执行'
  const tokens = cleaned.split(/\s+/).filter(Boolean)
  if (!tokens.length) return '命令执行'
  const tool = tokens[0]!.replace(/^.*[\\/]/, '')
  // 寻找最具辨识度的路径或非 flag 目标参数
  const pathLike = [...tokens.slice(1)]
    .reverse()
    .find(
      (token) =>
        /[\\/.]/.test(token) &&
        !token.startsWith('-') &&
        token.length > 2 &&
        token.length < 180,
    )
  const subcommand = tokens.slice(1).find((token) => !token.startsWith('-'))
  if (pathLike && pathLike !== subcommand) {
    const tail = pathLike
      .replace(/^['"]|['"]$/g, '')
      .replaceAll('\\', '/')
      .split('/')
      .slice(-2)
      .join('/')
    const base = subcommand
      ? `${tool} ${subcommand} · ${tail}`
      : `${tool} · ${tail}`
    return base.length > 52 ? `${base.slice(0, 51)}…` : base
  }
  const snippet = [tool, ...tokens.slice(1, 4)].join(' ')
  return snippet.length > 52 ? `${snippet.slice(0, 51)}…` : snippet
}

const findFirstDifferenceSnippet = (
  current: string,
  peers: readonly string[],
): string => {
  const normalizedCurrent = stripShellWrapper(current)
  let maxCommonPrefix = 0
  for (const peer of peers) {
    const normalizedPeer = stripShellWrapper(peer)
    if (normalizedPeer === normalizedCurrent) continue
    let idx = 0
    const limit = Math.min(normalizedCurrent.length, normalizedPeer.length)
    while (idx < limit && normalizedCurrent[idx] === normalizedPeer[idx]) {
      idx += 1
    }
    if (idx > maxCommonPrefix) maxCommonPrefix = idx
  }
  if (maxCommonPrefix <= 0 || maxCommonPrefix >= normalizedCurrent.length) {
    const tail = normalizedCurrent.slice(-26).trim()
    return tail ? `…${tail}` : ''
  }
  const start = Math.max(0, maxCommonPrefix - 4)
  const diffSlice = normalizedCurrent.slice(start, start + 30).trim()
  return diffSlice
    ? `${start > 0 ? '…' : ''}${diffSlice}${start + 30 < normalizedCurrent.length ? '…' : ''}`
    : ''
}

/**
 * V03: 生成可区分的命令短标题。
 * 保留顺序、工具名、路径末段与执行状态；同前缀多条命令自动补充差异片段。
 */
export const buildCodexCommandSummaries = (
  items: readonly CodexCommandTimelineItem[],
): CodexCommandSummary[] => {
  const baseTitles = items.map((item) =>
    extractCommandBaseTitle(item.detail.command),
  )
  const counts = new Map<string, number>()
  for (const title of baseTitles) {
    counts.set(title, (counts.get(title) ?? 0) + 1)
  }
  return items.map((item, index) => {
    const base = baseTitles[index] ?? '命令执行'
    let shortTitle = base
    if ((counts.get(base) ?? 0) > 1) {
      const peerCommands = items
        .filter((_, peerIndex) => baseTitles[peerIndex] === base)
        .map((peer) => peer.detail.command)
      const diffSnippet = findFirstDifferenceSnippet(
        item.detail.command,
        peerCommands,
      )
      if (diffSnippet) {
        shortTitle = `${base} (${diffSnippet})`
      }
    }
    const failed =
      item.header.status === CodexTimelineItemStatus.Failed ||
      (item.detail.exit_code !== null && item.detail.exit_code !== 0)
    const running =
      !failed && item.header.status === CodexTimelineItemStatus.Streaming
    const statusLabel = failed ? '失败' : running ? '执行中' : '完成'
    return {
      itemId: item.header.item_id,
      order: index + 1,
      shortTitle,
      statusLabel,
      failed,
      running,
      exitCode: item.detail.exit_code,
    }
  })
}

export type CodexClipboardCopyResult =
  | { ok: true }
  | { ok: false; reason: string }

/**
 * R03: 真实检测剪贴板写入结果，绝不假成功。
 * 不可用、无权限或非前台时返回明确原因，供界面提供手动复制入口。
 */
export const copyCodexText = async (
  text: string,
): Promise<CodexClipboardCopyResult> => {
  if (!import.meta.client) {
    return { ok: false, reason: '当前环境不支持剪贴板写入。' }
  }
  if (typeof document !== 'undefined' && !document.hasFocus()) {
    return {
      ok: false,
      reason: '页面未处于前台，浏览器阻止了自动复制，请手动选择复制。',
    }
  }
  if (!navigator.clipboard?.writeText) {
    return {
      ok: false,
      reason: '当前浏览器环境未开放剪贴板接口，请手动选择复制。',
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return { ok: true }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      return {
        ok: false,
        reason: '剪贴板权限受限或需要直接交互，请手动选择复制。',
      }
    }
    return { ok: false, reason: '写入剪贴板失败，请手动选择复制。' }
  }
}

const CODEX_LAST_ROUTE_SESSION_KEY = 'codex:last-route:v2'

export interface CodexLastRouteHint {
  path: string
  workspaceName?: string
  threadTitle?: string
}

export const readCodexLastRouteHint = (
  subjectId?: string,
): CodexLastRouteHint | null => {
  if (!import.meta.client || !subjectId) return null
  try {
    const raw = window.sessionStorage.getItem(CODEX_LAST_ROUTE_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CodexLastRouteHint> & {
      subjectId?: string
    }
    if (
      typeof parsed.path === 'string' &&
      parsed.subjectId === subjectId &&
      /^\/codex\/tasks(?:\/[^/?#]+)?(?:\?|$)/.test(parsed.path) &&
      !parsed.path.includes('\\')
    ) {
      return {
        path: parsed.path,
        workspaceName:
          typeof parsed.workspaceName === 'string'
            ? parsed.workspaceName.slice(0, 64)
            : undefined,
        threadTitle:
          typeof parsed.threadTitle === 'string'
            ? parsed.threadTitle.slice(0, 80)
            : undefined,
      }
    }
  } catch {
    return null
  }
  return null
}

export const writeCodexLastRouteHint = (
  subjectId: string,
  hint: CodexLastRouteHint,
): void => {
  if (!import.meta.client) return
  if (!hint.path.startsWith('/codex/') || hint.path.includes('\\')) return
  try {
    window.sessionStorage.setItem(
      CODEX_LAST_ROUTE_SESSION_KEY,
      JSON.stringify({
        subjectId,
        path: hint.path,
        workspaceName: hint.workspaceName?.slice(0, 64),
        threadTitle: hint.threadTitle?.slice(0, 80),
      }),
    )
  } catch {
    // 忽略受限存储环境异常
  }
}
