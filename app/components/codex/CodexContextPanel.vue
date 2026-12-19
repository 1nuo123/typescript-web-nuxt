<template>
  <div
    :class="wrapperClasses"
    :role="isOverlay ? 'dialog' : undefined"
    :aria-modal="isOverlay ? 'true' : undefined"
    :aria-label="isOverlay ? '会话上下文' : undefined"
  >
    <button
      v-if="presentation === 'drawer'"
      type="button"
      class="fixed inset-0 z-0 border-0 bg-[rgb(15_18_24/0.4)]"
      tabindex="-1"
      aria-label="关闭上下文抽屉"
      @click="closeContextRoute"
    />

    <aside
      ref="panelRef"
      :class="panelClasses"
      aria-label="会话上下文"
      tabindex="-1"
    >
      <header
        class="flex min-h-13 items-center gap-2 border-b border-line px-3"
      >
        <button
          v-if="selectedDiffFile"
          ref="backButton"
          type="button"
          class="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
          @click="returnToDiffFileList"
        >
          <ArrowLeft class="size-4" aria-hidden="true" />
          <span>文件列表</span>
        </button>
        <strong class="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
          {{ panelTitle }}
        </strong>
        <button
          type="button"
          data-codex-context-close
          class="grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink sm:size-9"
          title="关闭上下文"
          aria-label="关闭上下文"
          @click="closeContextRoute"
        >
          <X class="size-4.5 sm:size-4" aria-hidden="true" />
        </button>
      </header>

      <div
        class="grid grid-cols-3 gap-1 border-b border-line p-1.5"
        role="tablist"
        aria-label="上下文类型"
      >
        <button
          v-for="(tab, index) in tabs"
          :id="`codex-panel-tab-${tab.view}`"
          :key="tab.view"
          type="button"
          role="tab"
          aria-controls="codex-context-content"
          :tabindex="uiStore.contextView === tab.view ? 0 : -1"
          :aria-selected="uiStore.contextView === tab.view"
          class="flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-xs transition-colors sm:min-h-8"
          :class="
            uiStore.contextView === tab.view
              ? 'bg-surface-muted font-semibold text-ink'
              : 'text-ink-muted hover:bg-surface-muted/60 hover:text-ink'
          "
          @keydown="navigateTabs($event, index)"
          @click="activateTab(tab.view)"
        >
          <component :is="tab.icon" class="size-3.5" aria-hidden="true" />
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.count > 0"
            class="rounded-full bg-canvas px-1.5 py-0.5 text-[0.625rem] tabular-nums text-ink-muted"
            >{{ tab.count }}</span
          >
        </button>
      </div>

      <div
        id="codex-context-content"
        ref="contentRef"
        role="tabpanel"
        class="min-h-0 min-w-0 overflow-y-auto overscroll-contain p-3"
        :aria-labelledby="`codex-panel-tab-${uiStore.contextView}`"
      >
        <div
          v-if="
            uiStore.contextView !== CodexContextView.Approvals && historyMessage
          "
          class="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted"
          role="status"
        >
          <span>{{ historyMessage }}</span>
          <BaseButton
            v-if="canLoadHistory"
            size="sm"
            variant="secondary"
            @click="reloadHistory"
          >
            {{ canLoadEarlier ? '读取更早记录' : '重新加载历史' }}
          </BaseButton>
        </div>
        <template v-if="uiStore.contextView === CodexContextView.Changes">
          <div
            v-if="
              diffItems.length === 0 && (canConfirmEmpty || commandItems.length)
            "
            class="grid justify-items-center gap-2.5 py-10 text-center"
          >
            <p class="m-0 text-sm font-medium text-ink">
              {{
                canConfirmEmpty
                  ? '本会话暂无结构化变更'
                  : '已加载记录中暂无结构化变更'
              }}
            </p>
            <p class="m-0 max-w-xs text-xs leading-5 text-ink-muted">
              通过命令写入的文件可能未记录在结构化变更中，此处不代表磁盘没有变化。
            </p>
            <BaseButton
              v-if="commandItems.length > 0"
              size="sm"
              variant="secondary"
              @click="selectContextRoute(CodexContextView.Output)"
            >
              <TerminalSquare class="size-3.5" aria-hidden="true" />
              查看 {{ commandItems.length }} 条命令输出
            </BaseButton>
          </div>

          <div v-else-if="diffItems.length" class="grid min-w-0 gap-3">
            <!-- V01: 清晰区分变更批次与去重文件数 -->
            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2 text-xs"
            >
              <span class="font-medium text-ink">
                {{
                  historyIncomplete || partialDiffRecords
                    ? `已加载 ${diffItems.length} 次变更 · 涉及 ${uniqueDiffFileCount} 个文件`
                    : `${diffItems.length} 次变更 · 涉及 ${uniqueDiffFileCount} 个文件`
                }}
              </span>
              <span
                v-if="selectedDiff?.detail.diff.truncated"
                class="rounded bg-warning-soft px-1.5 py-0.5 text-[0.6875rem] text-warning"
              >
                仅当前片段
              </span>
            </div>

            <div
              v-if="diffItems.length > 1 || !selectedDiff"
              class="grid min-w-0 gap-1"
            >
              <label class="sr-only" for="codex-diff-batch-select">
                选择变更批次
              </label>
              <select
                id="codex-diff-batch-select"
                :value="selectedDiff?.header.item_id || ''"
                class="h-10 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-xs sm:h-9"
                aria-label="选择变更批次"
                @change="selectDiff"
              >
                <option v-if="!selectedDiff" disabled value="">
                  选择已加载的变更批次
                </option>
                <option
                  v-for="(item, index) in diffItems"
                  :key="item.header.item_id"
                  :value="item.header.item_id"
                >
                  第 {{ index + 1 }} 次变更 ·
                  {{ item.detail.diff.files.length }} 个文件
                  {{ summarizeBatchFiles(item) }}
                </option>
              </select>
            </div>

            <p v-if="!selectedDiff" class="m-0 text-xs text-ink-muted">
              所选变更批次不在当前记录中，请选择其他批次。
            </p>
            <CodexContentBody
              v-if="selectedDiff?.detail.content"
              :key="selectedDiff.header.item_id"
              :descriptor="selectedDiff.detail.content"
              :thread-id="selectedDiff.header.thread_id"
              :item-id="selectedDiff.header.item_id"
            />

            <!-- 单文件差异视图 -->
            <section
              v-if="selectedDiffFile"
              class="grid min-w-0 gap-3"
              aria-label="单文件变更页面"
            >
              <header class="grid min-w-0 gap-1.5">
                <div class="flex min-w-0 items-center gap-2">
                  <span class="shrink-0 text-xs text-ink-muted">{{
                    DIFF_CHANGE_KIND_LABELS[selectedDiffFile.change_kind]
                  }}</span>
                  <button
                    type="button"
                    class="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-sm font-semibold text-ink hover:bg-surface-muted"
                    :title="selectedDiffFile.path"
                    :aria-expanded="showFullSelectedPath"
                    @click="showFullSelectedPath = !showFullSelectedPath"
                  >
                    {{ formatCodexDiffPath(selectedDiffFile.path).fileName }}
                  </button>
                </div>
                <p
                  class="m-0 break-all px-1 font-mono text-[0.6875rem] text-ink-muted"
                >
                  {{
                    showFullSelectedPath
                      ? selectedDiffFile.path
                      : formatCodexDiffPath(selectedDiffFile.path)
                          .compactDirectory || selectedDiffFile.path
                  }}
                </p>
                <p
                  v-if="selectedDiffFile.old_path"
                  class="m-0 break-all px-1 text-[0.6875rem] text-ink-muted"
                >
                  重命名自：{{ selectedDiffFile.old_path }}
                </p>
              </header>

              <CodexDiffView
                :key="`${selectedDiff?.header.item_id}:${selectedDiffFile.path}`"
                :file="selectedDiffFile"
                :truncated="selectedDiff?.detail.diff.truncated"
              />
            </section>

            <!-- 文件列表 + 单项首段预览 -->
            <template v-else-if="selectedDiff?.detail.diff.files.length">
              <ul
                class="m-0 grid min-w-0 grid-cols-1 list-none gap-2 p-0"
                aria-label="变更文件列表"
              >
                <li v-for="{ file, stats, path } in fileRows" :key="file.path">
                  <button
                    type="button"
                    class="flex min-h-12 w-full min-w-0 items-start gap-2.5 rounded-lg border border-line bg-surface px-3 py-2.5 text-left text-xs transition-colors hover:bg-surface-muted"
                    :title="file.path"
                    :data-file-path="file.path"
                    @click="openDiffFile(file.path)"
                  >
                    <FileCode2
                      class="mt-0.5 size-4 shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate font-semibold text-ink">
                        {{ path.fileName }}
                      </span>
                      <span
                        v-if="path.compactDirectory"
                        class="mt-0.5 block truncate font-mono text-[0.6875rem] text-ink-muted"
                      >
                        {{ path.compactDirectory }}
                      </span>
                      <span
                        v-if="file.old_path"
                        class="mt-0.5 block truncate text-[0.6875rem] text-ink-muted"
                      >
                        原路径：{{ file.old_path }}
                      </span>
                    </span>
                    <span class="grid shrink-0 justify-items-end gap-1">
                      <span
                        class="rounded bg-surface-muted px-1.5 py-0.5 text-[0.6875rem] font-medium text-ink-muted"
                      >
                        {{ DIFF_CHANGE_KIND_LABELS[file.change_kind] }}
                      </span>
                      <span
                        v-if="stats.hasLineStats"
                        class="font-mono text-[0.6875rem] tabular-nums"
                      >
                        <span class="text-success">+{{ stats.additions }}</span>
                        /
                        <span class="text-danger">-{{ stats.deletions }}</span>
                      </span>
                      <span
                        v-else-if="file.binary"
                        class="text-[0.6875rem] text-ink-muted"
                      >
                        二进制
                      </span>
                      <span v-else class="text-[0.6875rem] text-ink-muted">
                        {{ file.large ? '文件过大' : '仅元数据' }}
                      </span>
                      <span
                        v-if="stats.partial"
                        class="text-[0.625rem] text-warning"
                      >
                        仅当前片段
                      </span>
                    </span>
                  </button>
                </li>
              </ul>

              <!-- V01: 当前批次只有单个文件且存在差异行时，直接展示首段预览减少点击层级 -->
              <section
                v-if="singleFilePreview"
                class="grid min-w-0 gap-2 rounded-lg border border-line bg-canvas p-2.5"
                aria-label="首段差异预览"
              >
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="font-medium text-ink">首段变更预览</span>
                  <button
                    type="button"
                    class="min-h-8 font-medium text-accent hover:underline"
                    @click="openDiffFile(singleFilePreview.file.path)"
                  >
                    {{
                      singleFilePreview.file.truncated ||
                      selectedDiff.detail.diff.truncated
                        ? '查看差异片段'
                        : '查看文件差异'
                    }}
                  </button>
                </div>
                <div
                  class="overflow-x-auto rounded-md border border-line bg-surface font-mono text-xs"
                >
                  <div
                    v-for="(line, idx) in singleFilePreview.lines"
                    :key="`preview-${idx}`"
                    class="whitespace-pre-wrap break-all px-2.5 py-0.5"
                    :class="previewLineClass(line.kind)"
                  >
                    {{ previewLinePrefix(line.kind) }}{{ line.content }}
                  </div>
                </div>
              </section>
            </template>

            <p v-else-if="selectedDiff" class="m-0 text-xs text-ink-muted">
              当前变更批次仅记录元数据，暂无可展示的文件差异行。
            </p>
          </div>
        </template>

        <!-- 输出页签 (V03, V04) -->
        <template v-else-if="uiStore.contextView === CodexContextView.Output">
          <p
            v-if="commandItems.length === 0 && canConfirmEmpty"
            class="m-0 py-10 text-center text-xs text-ink-muted"
          >
            当前会话还没有命令输出。
          </p>
          <div v-else-if="commandItems.length" class="grid min-w-0 gap-3">
            <!-- V03: 生成可区分的短标题（含序号、目标差异、状态与退出码），支持键盘上下切换 -->
            <div class="grid min-w-0 gap-1.5">
              <div
                class="flex items-center justify-between gap-2 text-xs text-ink-muted"
              >
                <label for="codex-command-select">
                  {{ historyIncomplete ? '已加载' : '共' }}
                  {{ commandItems.length }} 条命令
                </label>
                <span v-if="selectedCommandSummary">
                  第 {{ selectedCommandSummary.order }}/{{
                    commandItems.length
                  }}
                  条
                </span>
              </div>
              <select
                id="codex-command-select"
                :value="selectedCommand?.header.item_id || ''"
                class="h-10 w-full min-w-0 rounded-lg border border-line bg-surface px-2.5 text-xs sm:h-9"
                aria-label="选择命令输出"
                @change="selectCommand"
              >
                <option v-if="!selectedCommand" disabled value="">
                  选择已加载的命令
                </option>
                <option
                  v-for="summary in commandSummaries"
                  :key="summary.itemId"
                  :value="summary.itemId"
                >
                  #{{ summary.order }} · {{ summary.statusLabel }} ·
                  {{ summary.shortTitle }}
                </option>
              </select>
              <p
                v-if="selectedCommandSummary"
                class="m-0 break-all font-mono text-xs text-ink-muted"
              >
                {{ selectedCommandSummary.shortTitle }}
              </p>
            </div>

            <!-- V04: 输出优先模式，默认展示退出码与输出首行，原命令收紧为两行并可展开 -->
            <CodexCommandOutput
              v-if="selectedCommand"
              :key="selectedCommand.header.item_id"
              :item="selectedCommand"
              mode="context"
            />
            <p v-else class="m-0 text-xs text-ink-muted">
              所选命令不在当前记录中，请选择其他命令。
            </p>
            <CodexContentBody
              v-if="selectedCommand?.detail.content"
              :key="`body:${selectedCommand.header.item_id}`"
              :descriptor="selectedCommand.detail.content"
              :thread-id="selectedCommand.header.thread_id"
              :item-id="selectedCommand.header.item_id"
            />
          </div>
        </template>

        <!-- 审批页签 (V05) -->
        <template v-else>
          <p
            v-if="!canApprove"
            class="m-0 py-10 text-center text-xs text-ink-muted"
          >
            当前账号没有审批权限。
          </p>
          <template v-else>
            <AppAlert
              v-if="loadError || syncIssue"
              :variant="loadError ? 'danger' : 'warning'"
              :title="loadError ? '审批读取失败' : syncIssue"
              :description="loadError || '恢复连接后请重新核对。'"
            >
              <BaseButton
                size="sm"
                variant="secondary"
                :loading="approvalStore.loading"
                @click="refreshApprovals"
                >重试</BaseButton
              >
            </AppAlert>
            <p
              v-else-if="checking"
              class="m-0 flex items-center gap-2 text-xs text-ink-muted"
              role="status"
            >
              <LoaderCircle
                class="size-4 animate-spin text-accent"
                aria-hidden="true"
              />
              正在核对审批…
            </p>
            <p
              v-else-if="contextApprovals.length === 0"
              class="m-0 py-6 text-center text-sm font-medium text-ink"
            >
              本会话暂无待处理审批
            </p>
            <div class="grid gap-3">
              <CodexApprovalCard
                v-for="approval in contextApprovals"
                :key="approval.approval_id"
                :approval="approval"
              />
            </div>
            <NuxtLink
              :to="approvalsRoute"
              class="mt-3 inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-xs font-medium text-ink no-underline hover:bg-surface-muted"
            >
              前往审批中心
            </NuxtLink>
          </template>
        </template>
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowLeft,
  FileCode2,
  FileDiff,
  LoaderCircle,
  ShieldCheck,
  TerminalSquare,
  X,
} from '@lucide/vue'
import {
  CodexDiffLineKind,
  CodexTimelineItemKind,
  type CodexCommandTimelineItem,
  type CodexDiffFile,
  type CodexDiffTimelineItem,
} from '~/types/codex-item'
import { CodexApprovalState, type CodexApproval } from '~/types/codex-approval'
import { CodexThreadHistoryStatus } from '~/types/codex-thread'
import { CodexContextView } from '~/stores/codex-ui'
import { buildCodexApprovalsRoute } from '~/types/routes'
import { AuthScope } from '~/types/auth'
import { useCodexApprovalList } from '~/composables/useCodexApprovalList'
import {
  DIFF_CHANGE_KIND_LABELS,
  buildCodexCommandSummaries,
  computeCodexDiffFileStats,
  formatCodexDiffPath,
} from '~/utils/codex-presentation'

const props = withDefaults(
  defineProps<{
    presentation?: 'docked' | 'drawer' | 'fullscreen'
  }>(),
  {
    presentation: 'docked',
  },
)

const sessionStore = useCodexSessionStore()
const realtimeStore = useCodexRealtimeStore()
const approvalStore = useCodexApprovalsStore()
const uiStore = useCodexUiStore()
const route = useRoute()
const router = useRouter()

const panelRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
const backButton = ref<HTMLButtonElement | null>(null)
const authStore = useAuthStore()
const canApprove = computed(() => authStore.canScope(AuthScope.CodexApprove))
const { loadError, checking, syncIssue, refreshApprovals } =
  useCodexApprovalList()
const approvalsRoute = computed(() =>
  buildCodexApprovalsRoute({
    threadId: sessionStore.selectedThreadId ?? undefined,
    returnTo: route.fullPath,
  }),
)
watch(
  () => canApprove.value && uiStore.contextView === CodexContextView.Approvals,
  (visible) => {
    if (visible && !approvalStore.initialized) void refreshApprovals()
  },
  { immediate: true },
)
const showFullSelectedPath = ref(false)

const isOverlay = computed(() => props.presentation !== 'docked')

const wrapperClasses = computed(() => {
  if (props.presentation === 'docked') {
    return 'min-h-0 min-w-0 flex flex-col border-l border-line bg-surface'
  }
  if (props.presentation === 'drawer') {
    return 'fixed inset-0 z-50 flex justify-end'
  }
  return 'fixed inset-0 z-50 flex flex-col bg-surface'
})

const panelClasses = computed(() => {
  if (props.presentation === 'docked') {
    return 'codex-context grid h-full min-h-0 min-w-0 grid-rows-[auto_auto_minmax(0,1fr)] bg-surface'
  }
  if (props.presentation === 'drawer') {
    return 'codex-context relative z-10 grid h-full w-[min(90vw,440px)] min-h-0 min-w-0 grid-rows-[auto_auto_minmax(0,1fr)] border-l border-line bg-surface shadow-pop'
  }
  return 'codex-context grid h-full w-full min-h-0 min-w-0 grid-rows-[auto_auto_minmax(0,1fr)] bg-surface'
})

const diffItems = computed<CodexDiffTimelineItem[]>(() =>
  sessionStore.selectedTimeline.filter(
    (item): item is CodexDiffTimelineItem =>
      item.detail.kind === CodexTimelineItemKind.Diff,
  ),
)

const commandItems = computed<CodexCommandTimelineItem[]>(() =>
  sessionStore.selectedTimeline.filter(
    (item): item is CodexCommandTimelineItem =>
      item.detail.kind === CodexTimelineItemKind.Command,
  ),
)

const commandSummaries = computed(() =>
  buildCodexCommandSummaries(commandItems.value),
)

const partialDiffRecords = computed(() =>
  diffItems.value.some(
    (item) =>
      item.detail.diff.truncated ||
      item.detail.diff.files.some((file) => file.truncated),
  ),
)
const uniqueDiffFileCount = computed(() => {
  const paths = new Set<string>()
  for (const item of diffItems.value) {
    for (const file of item.detail.diff.files) {
      paths.add(file.path)
    }
  }
  return paths.size
})

const historyIncomplete = computed(
  () =>
    Boolean(sessionStore.selectedHistoryCursor) ||
    sessionStore.selectedHistoryStatus !== CodexThreadHistoryStatus.Complete,
)

const earlierLoading = ref(false)
const earlierError = ref('')
const isHistoryLoading = computed(
  () =>
    earlierLoading.value ||
    sessionStore.snapshotRecoveryInFlight ||
    realtimeStore.historyStatus === 'loading',
)
const isHistoryFailed = computed(() => realtimeStore.historyStatus === 'failed')

const canConfirmEmpty = computed(
  () =>
    !isHistoryLoading.value &&
    !isHistoryFailed.value &&
    !historyIncomplete.value,
)
const canLoadEarlier = computed(
  () => Boolean(sessionStore.selectedHistoryCursor) && !isHistoryFailed.value,
)
const canLoadHistory = computed(
  () =>
    sessionStore.selectedThreadId &&
    !isHistoryLoading.value &&
    (canLoadEarlier.value ||
      isHistoryFailed.value ||
      sessionStore.selectedHistoryStatus !==
        CodexThreadHistoryStatus.OmittedTooLarge),
)
const historyMessage = computed(() => {
  if (isHistoryLoading.value) return '正在读取会话历史…'
  if (isHistoryFailed.value) return '会话历史读取失败，当前记录可能不完整。'
  if (earlierError.value) return earlierError.value
  if (canLoadEarlier.value) return '仅显示已加载的记录。'
  switch (sessionStore.selectedHistoryStatus) {
    case CodexThreadHistoryStatus.Complete:
      return ''
    case CodexThreadHistoryStatus.OmittedTooLarge:
      return '历史超出远程读取上限，请在本机 Codex 中查看。'
    case CodexThreadHistoryStatus.NotMaterialized:
      return '本机会话尚未生成历史记录。'
    case CodexThreadHistoryStatus.NotAvailableYet:
      return '历史正文暂不可读取，请稍后重试。'
    default:
      return '会话历史尚未加载。'
  }
})

const pendingApprovals = computed(() =>
  sessionStore.selectedThreadId
    ? approvalStore.pendingForThread(sessionStore.selectedThreadId)
    : [],
)

const contextApprovals = computed<CodexApproval[]>(() =>
  sessionStore.selectedThreadId
    ? Object.values(approvalStore.approvalsById)
        .filter(
          (approval) =>
            approval.thread_id === sessionStore.selectedThreadId &&
            [
              CodexApprovalState.Pending,
              CodexApprovalState.Claimed,
              CodexApprovalState.DeliveryFailed,
            ].includes(approval.state),
        )
        .sort(
          (left, right) =>
            right.updated_at.localeCompare(left.updated_at) ||
            right.approval_id.localeCompare(left.approval_id),
        )
    : [],
)

const findSelection = <
  T extends CodexCommandTimelineItem | CodexDiffTimelineItem,
>(
  items: T[],
): T | null => {
  const id = uiStore.selectedContextItemId
  return id
    ? (items.find((item) => item.header.item_id === id) ?? null)
    : (items.at(-1) ?? null)
}
const selectedDiff = computed(() => findSelection(diffItems.value))

const selectedCommand = computed(() => findSelection(commandItems.value))

const selectedCommandSummary = computed(
  () =>
    commandSummaries.value.find(
      (summary) => summary.itemId === selectedCommand.value?.header.item_id,
    ) ?? null,
)

/** diffFile 只记录当前页面选择，避免将 Diff 正文或文件内容复制到浏览器存储。 */
const selectedDiffFile = computed<CodexDiffFile | null>(() => {
  if (uiStore.contextView !== CodexContextView.Changes) return null
  const path =
    typeof route.query.diffFile === 'string' ? route.query.diffFile : null
  if (!path) return null
  return (
    selectedDiff.value?.detail.diff.files.find((file) => file.path === path) ??
    null
  )
})

watch(
  () => selectedDiffFile.value?.path,
  (path, previous) => {
    showFullSelectedPath.value = false
    if (path) {
      if (contentRef.value) contentRef.value.scrollTop = 0
      backButton.value?.focus({ preventScroll: true })
    } else if (
      previous &&
      uiStore.contextView === CodexContextView.Changes &&
      uiStore.contextPanelOpen
    ) {
      const button = Array.from(
        contentRef.value?.querySelectorAll<HTMLElement>('[data-file-path]') ??
          [],
      ).find((element) => element.dataset.filePath === previous)
      button?.focus()
    }
  },
  { flush: 'post' },
)

watch(
  () => [uiStore.contextView, uiStore.selectedContextItemId],
  () => {
    if (contentRef.value) contentRef.value.scrollTop = 0
  },
  { flush: 'post' },
)
watch(
  () => sessionStore.selectedThreadId,
  () => {
    earlierLoading.value = false
    earlierError.value = ''
  },
)

const singleFilePreview = computed(() => {
  if (selectedDiffFile.value) return null
  const files = selectedDiff.value?.detail.diff.files ?? []
  if (files.length !== 1) return null
  const file = files[0]!
  if (file.binary || file.large || !file.hunks.length) return null
  const firstLines = file.hunks[0]?.lines.slice(0, 8) ?? []
  if (!firstLines.length) return null
  return { file, lines: firstLines }
})

const panelTitle = computed(() => {
  if (selectedDiffFile.value) {
    return formatCodexDiffPath(selectedDiffFile.value.path).fileName
  }
  if (uiStore.contextView === CodexContextView.Changes) return '文件变更'
  if (uiStore.contextView === CodexContextView.Output) return '命令输出'
  return '会话审批'
})

const tabs = computed(() => [
  {
    view: CodexContextView.Changes,
    label: '变更',
    icon: FileDiff,
    count: diffItems.value.length,
  },
  {
    view: CodexContextView.Output,
    label: '输出',
    icon: TerminalSquare,
    count: commandItems.value.length,
  },
  {
    view: CodexContextView.Approvals,
    label: '审批',
    icon: ShieldCheck,
    count: pendingApprovals.value.length,
  },
])

const fileRows = computed(() => {
  const diff = selectedDiff.value?.detail.diff
  return (
    diff?.files.map((file) => ({
      file,
      path: formatCodexDiffPath(file.path),
      stats: computeCodexDiffFileStats(file, diff.truncated),
    })) ?? []
  )
})

const summarizeBatchFiles = (item: CodexDiffTimelineItem): string => {
  const { files, truncated } = item.detail.diff
  if (!files.length) return truncated ? '仅当前片段' : '仅元数据'
  const summary = files
    .slice(0, 3)
    .map((file) => {
      const path = formatCodexDiffPath(file.path)
      return `${DIFF_CHANGE_KIND_LABELS[file.change_kind]} ${path.fileName}${path.compactDirectory ? ' · ' + path.compactDirectory : ''}`
    })
    .join('、')
  return `${summary}${files.length > 3 ? ' 等' : ''}${truncated ? '（仅当前片段）' : ''}`
}

const previewLineClass = (kind: CodexDiffLineKind): string => {
  if (kind === CodexDiffLineKind.Addition)
    return 'bg-success-soft/70 text-success'
  if (kind === CodexDiffLineKind.Deletion)
    return 'bg-danger-soft/70 text-danger'
  return 'text-ink-muted'
}

const previewLinePrefix = (kind: CodexDiffLineKind): string => {
  if (kind === CodexDiffLineKind.Addition) return '+ '
  if (kind === CodexDiffLineKind.Deletion) return '- '
  return '  '
}

const selectDiff = (event: Event): void => {
  selectContextRoute(
    CodexContextView.Changes,
    (event.target as HTMLSelectElement).value,
  )
}

const selectCommand = (event: Event): void => {
  selectContextRoute(
    CodexContextView.Output,
    (event.target as HTMLSelectElement).value,
  )
}

const activateTab = (view: CodexContextView): void => {
  if (uiStore.contextView !== view) selectContextRoute(view)
}
const navigateTabs = (event: KeyboardEvent, index: number): void => {
  const count = tabs.value.length
  const destinations: Record<string, number> = {
    ArrowLeft: (index + count - 1) % count,
    ArrowRight: (index + 1) % count,
    Home: 0,
    End: count - 1,
  }
  const next = destinations[event.key]
  if (typeof next !== 'number') return
  event.preventDefault()
  const tab = tabs.value[next]
  if (!tab) return
  panelRef.value
    ?.querySelector<HTMLElement>(`#codex-panel-tab-${tab.view}`)
    ?.focus()
  activateTab(tab.view)
}

/** 使用 replace 保持面板切换不污染历史栈，同时让深链成为唯一状态来源。 */
const selectContextRoute = (
  view: CodexContextView,
  selectedItemId: string | null = null,
): void => {
  uiStore.selectContext(view, selectedItemId)
  const query: typeof route.query = {
    ...route.query,
    context: view,
  }
  if (selectedItemId) query.contextItem = selectedItemId
  else delete query.contextItem
  delete query.diffFile
  void navigateTo(
    { path: route.path, query, hash: route.hash },
    { replace: true },
  )
}

/** 文件预览使用独立历史状态，使浏览器返回操作恢复文件列表而不影响时间线布局。 */
const openDiffFile = (filePath: string): void => {
  if (!selectedDiff.value) return
  uiStore.selectContext(
    CodexContextView.Changes,
    selectedDiff.value.header.item_id,
  )
  const query: typeof route.query = {
    ...route.query,
    context: CodexContextView.Changes,
    contextItem: selectedDiff.value.header.item_id,
    diffFile: filePath,
  }
  const target = { path: route.path, query, hash: route.hash }
  const state = router.options.history.state
  if (state.codexFilePath === route.path) {
    void router.replace(target)
    return
  }
  void router.push({
    ...target,
    state: {
      codexFilePath: route.path,
      codexPanelPath: state.codexPanelPath === route.path ? route.path : null,
    },
  })
}

const returnToDiffFileList = (): void => {
  if (router.options.history.state.codexFilePath === route.path) {
    router.back()
    return
  }
  const query = { ...route.query }
  delete query.diffFile
  void navigateTo(
    { path: route.path, query, hash: route.hash },
    { replace: true },
  )
}

const closeContextRoute = (): void => {
  // 仅回退由本会话自己推入的记录。外部深链没有可保证的上一页。
  const state = router.options.history.state
  if (state.codexPanelPath === route.path) {
    router.go(state.codexFilePath === route.path ? -2 : -1)
    return
  }
  const query = { ...route.query }
  delete query.context
  delete query.contextItem
  delete query.diffFile
  void router.replace({
    path: route.path,
    query,
    hash: route.hash,
    state: { codexFilePath: null, codexPanelPath: null },
  })
}

const reloadHistory = async (): Promise<void> => {
  if (!canLoadHistory.value) return
  const thread = sessionStore.selectedThreadId
  earlierError.value = ''
  if (canLoadEarlier.value) {
    earlierLoading.value = true
    try {
      await sessionStore.loadMoreHistory()
    } catch {
      if (sessionStore.selectedThreadId === thread)
        earlierError.value = '更早的会话记录读取失败。'
    } finally {
      if (sessionStore.selectedThreadId === thread) earlierLoading.value = false
    }
    return
  }
  await sessionStore.retrySelectedHistory()
}

// L04: 覆盖/抽屉态启用可访问焦点锁与背景 inert；并排停靠展示时自动解除
useCodexOverlayFocusTrap({
  active: isOverlay,
  container: panelRef,
  initialFocusSelector: '[data-codex-context-close]',
  onEscape: closeContextRoute,
})
</script>
