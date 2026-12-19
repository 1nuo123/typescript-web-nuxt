<template>
  <section class="codex-page h-full min-h-0 overflow-y-auto p-4 sm:p-6">
    <CodexMobilePageHeader
      title="审批中心"
      :back-to="returnRoute || undefined"
      :back-label="returnRoute ? '返回会话' : undefined"
    />
    <div class="mx-auto grid w-full max-w-3xl gap-5">
      <!-- V07: 单一清晰标题，不重复堆叠“审批中心 / 审批 / 0 项待处理 / 没有待处理审批” -->
      <header
        class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4"
      >
        <div class="min-w-0">
          <h1 class="m-0 hidden text-xl font-semibold md:block">审批中心</h1>
          <p class="mt-0 mb-0 text-xs text-ink-muted md:mt-1">
            {{ selectedThreadId ? '当前会话' : '全部会话' }}
            <template v-if="visiblePendingApprovals.length">
              · {{ visiblePendingApprovals.length }} 项待处理
            </template>
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <BaseButton
            size="sm"
            variant="ghost"
            :loading="approvalStore.loading"
            @click="refreshApprovals"
          >
            <RefreshCw class="size-3.5" aria-hidden="true" />
            刷新
          </BaseButton>
          <NuxtLink
            v-if="returnRoute"
            :to="returnRoute"
            class="hidden md:inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink no-underline hover:bg-surface-muted"
          >
            <ArrowLeft class="size-3.5" aria-hidden="true" />
            返回会话
          </NuxtLink>
        </div>
      </header>

      <AppAlert
        v-if="loadError || syncIssue"
        :variant="loadError ? 'danger' : 'warning'"
        :title="loadError ? '审批列表加载失败' : syncIssue"
        :description="loadError || '已有记录可能过期，恢复连接后请重新核对。'"
      >
        <BaseButton
          size="sm"
          variant="secondary"
          :loading="approvalStore.loading"
          @click="refreshApprovals"
        >
          重试
        </BaseButton>
      </AppAlert>
      <div
        v-else-if="checking"
        class="flex justify-center items-center gap-3 py-10 text-sm text-ink-muted"
        role="status"
      >
        <LoaderCircle
          class="size-5 animate-spin text-accent"
          aria-hidden="true"
        />
        正在核对审批…
      </div>

      <EmptyState
        v-else-if="visiblePendingApprovals.length === 0"
        title="暂无待处理审批"
        description="新的命令、文件变更或权限请求会在此显示。"
      />

      <AppAlert
        v-if="batchError"
        variant="danger"
        title="批量审批未完成"
        :description="batchError"
      />
      <div v-if="visiblePendingApprovals.length" class="grid gap-5">
        <section
          v-for="group in approvalGroups"
          :key="group.key"
          class="grid gap-3"
        >
          <header class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="m-0 text-sm font-semibold">{{ group.label }}</h2>
            <BaseButton
              v-if="group.canApproveReadOnly"
              size="sm"
              variant="secondary"
              :disabled="
                group.submitting ||
                Boolean(submittingGroup) ||
                Boolean(syncIssue) ||
                Boolean(loadError) ||
                checking
              "
              @click="approveReadOnlyGroup(group)"
            >
              <CheckCheck class="size-3.5" aria-hidden="true" />
              {{ group.submitting ? '提交中…' : '允许本组只读命令' }}
            </BaseButton>
          </header>
          <CodexApprovalCard
            v-for="approval in group.items"
            :key="approval.approval_id"
            :approval="approval"
          />
        </section>
      </div>

      <section
        v-if="visibleRecentlyResolved.length"
        class="grid gap-2.5 border-t border-line pt-4"
      >
        <h2 class="m-0 text-sm font-semibold">最近处理</h2>
        <CodexApprovalCard
          v-for="approval in visibleRecentlyResolved"
          :key="`resolved-${approval.approval_id}`"
          :approval="approval"
        />
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowLeft, CheckCheck, LoaderCircle, RefreshCw } from '@lucide/vue'
import {
  CodexApprovalDecision,
  CodexApprovalDecisionState,
  CodexApprovalKind,
  CodexApprovalRiskLevel,
  CodexApprovalState,
  type CodexApproval,
} from '~/types/codex-approval'
import { useCodexApprovalList } from '~/composables/useCodexApprovalList'
import { AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import { CODEX_TASKS_ROUTE, LOGIN_ROUTE } from '~/types/routes'

interface ApprovalGroup {
  key: string
  label: string
  items: CodexApproval[]
  canApproveReadOnly: boolean
  submitting: boolean
}

definePageMeta({
  path: '/codex/approval-center',
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexApprove],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: 'Codex 审批中心',
})

const approvalStore = useCodexApprovalsStore()
const { loadError, checking, syncIssue, refreshApprovals } =
  useCodexApprovalList()
const authStore = useAuthStore()
const route = useRoute()

const batchError = ref('')
const submittingGroup = ref<string | null>(null)
const selectedThreadId = computed(() =>
  typeof route.query.threadId === 'string' ? route.query.threadId : null,
)
const returnRoute = computed(() => {
  const candidate = route.query.returnTo
  return typeof candidate === 'string' &&
    candidate.startsWith(`${CODEX_TASKS_ROUTE}/`) &&
    !candidate.includes('\\')
    ? candidate
    : null
})

const visiblePendingApprovals = computed(() =>
  selectedThreadId.value
    ? approvalStore.pending.filter(
        (approval) => approval.thread_id === selectedThreadId.value,
      )
    : approvalStore.pending,
)
const visibleRecentlyResolved = computed(() =>
  selectedThreadId.value
    ? approvalStore.recentlyResolved.filter(
        (approval) => approval.thread_id === selectedThreadId.value,
      )
    : approvalStore.recentlyResolved,
)

const returnedToConversation = ref(false)

const isSubmitting = (approval: CodexApproval): boolean =>
  approvalStore.decisionStateById[approval.approval_id] ===
  CodexApprovalDecisionState.Submitting

const approvalGroups = computed<ApprovalGroup[]>(() => {
  const groups = new Map<string, CodexApproval[]>()
  for (const approval of visiblePendingApprovals.value) {
    const key = JSON.stringify([
      approval.host_id,
      approval.thread_id,
      approval.turn_id,
      approval.turn_id ? null : approval.approval_id,
    ])
    groups.set(key, [...(groups.get(key) ?? []), approval])
  }
  return [...groups.entries()].map(([key, items]) => ({
    key,
    label: items[0]?.turn_id ? '本轮审批' : '独立审批',
    items,
    canApproveReadOnly:
      items.length > 1 &&
      authStore.canScope(AuthScope.CodexApprove) &&
      authStore.canScope(AuthScope.CodexTerminal) &&
      items.every(
        (approval) =>
          approval.approval_kind === CodexApprovalKind.Command &&
          approval.risk_level === CodexApprovalRiskLevel.Normal &&
          approval.display_summary.read_only &&
          approval.display_summary.allowed_actions.includes(
            CodexApprovalDecision.Accept,
          ),
      ),
    submitting: submittingGroup.value === key || items.some(isSubmitting),
  }))
})

const approveReadOnlyGroup = async (group: ApprovalGroup): Promise<void> => {
  if (
    submittingGroup.value ||
    !group.canApproveReadOnly ||
    group.submitting ||
    checking.value ||
    syncIssue.value ||
    loadError.value
  )
    return
  submittingGroup.value = group.key
  batchError.value = ''
  try {
    for (const approval of group.items) {
      const current = approvalStore.approvalsById[approval.approval_id]
      if (
        !current ||
        current.state !== CodexApprovalState.Pending ||
        isSubmitting(current)
      )
        continue
      if (
        current.version !== approval.version ||
        current.payload_digest !== approval.payload_digest ||
        !authStore.canScope(AuthScope.CodexApprove) ||
        !authStore.canScope(AuthScope.CodexTerminal)
      ) {
        batchError.value = '请求或审批权限已变化，请重新核对余下请求。'
        return
      }
      await approvalStore.decide(approval, CodexApprovalDecision.Accept)
    }
  } catch (error) {
    batchError.value =
      error instanceof Error ? error.message : '请重新核对余下请求。'
  } finally {
    submittingGroup.value = null
  }
}

watch(
  () => approvalStore.lastResolvedApproval,
  (approval) => {
    if (
      returnedToConversation.value ||
      !approval ||
      (approval.state !== CodexApprovalState.Applied &&
        approval.state !== CodexApprovalState.Cancelled) ||
      !returnRoute.value ||
      approval.thread_id !== selectedThreadId.value ||
      approvalStore.pendingForThread(approval.thread_id).length > 0
    ) {
      return
    }
    returnedToConversation.value = true
    void navigateTo(returnRoute.value)
  },
)

onMounted(refreshApprovals)
</script>
