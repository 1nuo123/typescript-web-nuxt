import {
  CodexTimelineItemKind,
  CodexTimelineItemStatus,
  type CodexTimelineRenderableItem,
} from '~/types/codex-item'
import { CodexTurnStatus, type CodexTurn } from '~/types/codex-turn'

export interface CodexTurnOutcomeMeta {
  turnId: string | null
  diffCount: number
  commandCount: number
  latestDiffItemId: string | null
  latestCommandItemId: string | null
  turnStatus: 'completed' | 'failed' | 'interrupted' | 'active' | null
  incomplete: boolean
}

export type CodexTimelineDisplayRow =
  | {
      kind: 'item'
      key: string
      itemId: string
      containedItemIds: string[]
      item: CodexTimelineRenderableItem
      turnOutcome: CodexTurnOutcomeMeta | null
    }
  | {
      kind: 'process_group'
      key: string
      itemId: string
      turnId: string | null
      containedItemIds: string[]
      items: CodexTimelineRenderableItem[]
      configNoticeText: string | null
      configChanged: boolean
      commandCount: number
      diffCount: number
      planCount: number
      running: boolean
      incomplete: boolean
    }

// 只归并已知配置格式。未知通知、警告及需要用户处理的提示始终留在阅读流里。
const CONFIG_NOTICE =
  /^(?:(?:模型|model)\s*[:：]\s*[\w./-]+|[\w./-]+\s*·\s*[\w-]+)(?:\s*·\s*[^·\n]+)*$/i
const ACTION_OR_ALERT =
  /失败|错误|警告|注意|异常|拒绝|超时|中断|不可用|过期|阻断|请求确认|待确认|请(?!求)|等待|待审批|需要你|需要用户|无权限|不足|无法|需处理|warning|error|failed|denied|blocked|pending|confirm|required/i

export const localCodexOperationId = (
  item: CodexTimelineRenderableItem,
): string | null => {
  if (
    item.detail.kind !== CodexTimelineItemKind.UserMessage ||
    !item.header.item_id.startsWith('local-')
  )
    return null
  const id = item.header.item_id.slice('local-'.length)
  return id &&
    (!item.header.client_operation_id || id === item.header.client_operation_id)
    ? id
    : null
}

export const isEmptyCodexNotice = (
  item: CodexTimelineRenderableItem,
): boolean =>
  item.detail.kind === CodexTimelineItemKind.Notice &&
  item.header.status === CodexTimelineItemStatus.Completed &&
  !item.detail.content &&
  !item.detail.text.trim() &&
  /^(?:状态|提示|notice|status)?$/i.test(item.detail.label.trim())

export const isFailedCodexItem = (item: CodexTimelineRenderableItem): boolean =>
  item.header.status === CodexTimelineItemStatus.Failed ||
  (item.detail.kind === CodexTimelineItemKind.Command &&
    item.detail.exit_code != null &&
    item.detail.exit_code !== 0)

const isProcessItem = (item: CodexTimelineRenderableItem): boolean => {
  if (isFailedCodexItem(item)) return false
  switch (item.detail.kind) {
    case CodexTimelineItemKind.Command:
    case CodexTimelineItemKind.Diff:
    case CodexTimelineItemKind.Plan:
      return true
    case CodexTimelineItemKind.Notice: {
      const { label, text, content } = item.detail
      return (
        item.header.status === CodexTimelineItemStatus.Completed &&
        (!content || content.availability === 'inline') &&
        /^(?:状态|配置|运行配置|模型配置|执行配置|status|configuration)?$/i.test(
          label.trim(),
        ) &&
        !ACTION_OR_ALERT.test(text) &&
        CONFIG_NOTICE.test(text.trim())
      )
    }
    default:
      return false
  }
}

const normalizeTurnStatus = (
  status?: string,
): CodexTurnOutcomeMeta['turnStatus'] => {
  switch (status) {
    case CodexTurnStatus.Active:
    case CodexTurnStatus.Pending:
      return 'active'
    case CodexTurnStatus.Completed:
    case CodexTurnStatus.Interrupted:
    case CodexTurnStatus.Failed:
      return status
    default:
      return null
  }
}

type ProcessGroup = Extract<CodexTimelineDisplayRow, { kind: 'process_group' }>

interface TurnRows {
  outcome: CodexTurnOutcomeMeta
  lastAnswerId?: string
  group?: ProcessGroup
}

/** 先按权威轮次收齐记录，再在首条过程或最终回答的位置插入摘要。 */
export const buildCodexTimelineDisplayRows = (
  items: readonly CodexTimelineRenderableItem[],
  turnsById: Readonly<Record<string, CodexTurn>>,
): CodexTimelineDisplayRow[] => {
  const turns = new Map<string, TurnRows>()
  const grouped = new Set<string>()
  for (const item of items) {
    const { item_id: id, turn_id: turnId, thread_id: threadId } = item.header
    // 未指明轮次的配置只就地折叠，不能据相邻关系把命令归给另一轮。
    const key = turnId ? 'turn:' + turnId : 'item:' + id
    let turn = turns.get(key)
    if (!turn) {
      const record = turnId ? turnsById[turnId] : undefined
      const matching = record?.thread_id === threadId ? record : undefined
      turn = {
        outcome: {
          turnId,
          diffCount: 0,
          commandCount: 0,
          latestDiffItemId: null,
          latestCommandItemId: null,
          turnStatus: normalizeTurnStatus(matching?.status),
          incomplete: matching?.items_complete === false,
        },
      }
      turns.set(key, turn)
    }
    const { outcome } = turn
    if (item.detail.kind === 'evicted') {
      outcome.incomplete = true
      if (item.detail.original_kind === CodexTimelineItemKind.AgentMessage)
        turn.lastAnswerId = id
      continue
    }
    if (item.detail.kind === CodexTimelineItemKind.AgentMessage) {
      turn.lastAnswerId = id
    } else if (item.detail.kind === CodexTimelineItemKind.Command) {
      outcome.commandCount++
      outcome.latestCommandItemId = id
    } else if (item.detail.kind === CodexTimelineItemKind.Diff) {
      outcome.diffCount++
      outcome.latestDiffItemId = id
    }

    if (
      !isProcessItem(item) ||
      (!turnId && item.detail.kind !== CodexTimelineItemKind.Notice)
    )
      continue
    const group: ProcessGroup = (turn.group ??= {
      kind: 'process_group',
      key: 'process:' + key,
      itemId: id,
      turnId,
      containedItemIds: [],
      items: [],
      configNoticeText: null,
      configChanged: false,
      commandCount: 0,
      diffCount: 0,
      planCount: 0,
      running: false,
      incomplete: false,
    })
    grouped.add(id)
    group.containedItemIds.push(id)
    group.items.push(item)
    group.running ||= item.header.status === CodexTimelineItemStatus.Streaming
    if (item.detail.kind === CodexTimelineItemKind.Command) group.commandCount++
    if (item.detail.kind === CodexTimelineItemKind.Diff) group.diffCount++
    if (item.detail.kind === CodexTimelineItemKind.Plan) group.planCount++
    if (item.detail.kind === CodexTimelineItemKind.Notice) {
      const config = item.detail.text.trim().replace(/\s+/g, ' ')
      group.configChanged ||=
        group.configNoticeText !== null && group.configNoticeText !== config
      group.configNoticeText = config
    }
  }

  const rows: CodexTimelineDisplayRow[] = []
  let previousConfig: string | null = null
  for (const item of items) {
    if (isEmptyCodexNotice(item)) continue
    const { item_id: id, turn_id: turnId } = item.header
    const turn = turns.get(turnId ? 'turn:' + turnId : 'item:' + id)!
    const isLastAnswer = turn.lastAnswerId === id
    const { group, outcome } = turn
    if (group && (group.itemId === id || isLastAnswer)) {
      if (group.configNoticeText) {
        group.configChanged ||=
          previousConfig !== null && previousConfig !== group.configNoticeText
        previousConfig = group.configNoticeText
      }
      group.incomplete = outcome.incomplete
      rows.push(group)
      delete turn.group
    }
    if (grouped.has(id)) continue
    rows.push({
      kind: 'item',
      key: 'item:' + id,
      itemId: id,
      containedItemIds: [id],
      item,
      turnOutcome: isLastAnswer ? outcome : null,
    })
  }
  return rows
}
