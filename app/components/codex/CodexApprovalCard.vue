<template>
  <article
    class="codex-card grid min-w-0 gap-2.5 [overflow-wrap:anywhere] rounded-xl border border-line bg-surface"
    :class="compact ? 'p-3' : 'p-4 gap-3'"
  >
    <header class="flex min-w-0 items-start justify-between gap-2.5">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="rounded bg-surface-muted px-1.5 py-0.5 text-[0.6875rem] font-medium text-ink-muted"
          >
            {{ kindLabel }}
          </span>
          <h3 class="m-0 text-sm leading-5 font-semibold text-ink">
            {{ approval.display_summary.title || 'Codex 审批' }}
          </h3>
        </div>
        <p class="mt-1 mb-0 text-xs leading-5 text-ink-muted">
          {{
            approval.display_summary.reason ||
            approval.display_summary.risk_reason ||
            'Codex 请求继续执行。'
          }}
          <span v-if="approval.display_summary.workspace_name" class="block"
            >项目 · {{ approval.display_summary.workspace_name }}</span
          >
          <span
            v-if="
              approval.display_summary.risk_reason &&
              approval.display_summary.reason &&
              approval.display_summary.risk_reason !==
                approval.display_summary.reason
            "
            class="block text-warning"
            >{{ approval.display_summary.risk_reason }}</span
          >
        </p>
      </div>
      <BaseBadge :tone="riskTone" class="shrink-0">
        {{ riskLabel }}
      </BaseBadge>
    </header>

    <!-- V06: 就近展示作用范围摘要；长命令与文件差异在紧凑态下按需展开 -->
    <p
      v-if="scopeSummaryText"
      class="m-0 line-clamp-2 break-all rounded-md bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
      :title="scopeSummaryText"
    >
      {{ scopeSummaryText }}
    </p>

    <details
      v-if="hasExpandableDetails"
      :open="!compact"
      class="min-w-0 text-xs"
    >
      <summary
        class="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-xs font-medium text-accent hover:underline"
      >
        <span>{{
          commandSummary
            ? '查看命令与工作目录'
            : fileChangeSummary
              ? '查看文件变更范围'
              : '查看权限范围'
        }}</span>
      </summary>
      <dl class="m-0 mt-2 grid gap-2 text-xs">
        <div v-if="commandSummary?.working_directory" class="grid gap-0.5">
          <dt class="text-ink-muted">工作目录</dt>
          <dd class="m-0 break-all font-mono text-ink">
            {{ commandSummary.working_directory }}
          </dd>
        </div>
        <div v-if="commandSummary?.command" class="grid gap-1">
          <dt class="text-ink-muted">命令</dt>
          <dd
            class="m-0 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-surface-muted p-2 font-mono break-all"
          >
            {{ commandSummary.command }}
          </dd>
        </div>
        <div
          v-for="(action, index) in commandSummary?.command_actions ?? []"
          :key="`${approval.approval_id}-action-${index}`"
          class="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3"
        >
          <dt class="text-ink-muted">{{ actionLabel(action.action_type) }}</dt>
          <dd class="m-0 min-w-0 break-all">
            <code>{{ action.command }}</code>
            <span v-if="action.path" class="mt-1 block text-ink-muted">
              路径：{{ action.path }}
            </span>
          </dd>
        </div>
        <div v-if="fileChangeSummary?.file_scope.length">
          <dt class="text-ink-muted">文件范围</dt>
          <dd class="m-0 break-all">
            {{ fileChangeSummary.file_scope.join('、') }}
          </dd>
        </div>
        <div v-if="permissionsSummary?.extra_root_requested">
          <dt class="text-ink-muted">目录权限</dt>
          <dd class="m-0">请求访问额外目录</dd>
        </div>
        <div
          v-for="change in fileChangeSummary?.file_changes ?? []"
          :key="`${approval.approval_id}-${change.path}`"
          class="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3"
        >
          <dt class="text-ink-muted">文件变更</dt>
          <dd class="m-0 min-w-0 break-all">
            {{ change.path }} · {{ fileChangeLabel(change.change_kind) }}
            <BaseBadge v-if="change.sensitive" tone="warning" class="ml-1">
              敏感路径
            </BaseBadge>
            <pre
              v-if="change.diff !== null && change.diff !== undefined"
              class="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-all border-l-2 border-line pl-2 text-xs leading-5"
              >{{ change.diff }}</pre
            >
            <span v-if="change.truncated" class="mt-1 block text-ink-muted"
              >内容已截断</span
            >
          </dd>
        </div>
        <div
          v-if="permissionsSummary?.permission_names.length"
          class="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3"
        >
          <dt class="text-ink-muted">额外权限</dt>
          <dd class="m-0 break-all">
            {{ permissionsSummary.permission_names.join('、') }}
          </dd>
        </div>
        <div
          v-if="permissionsSummary?.network_requested"
          class="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3"
        >
          <dt class="text-ink-muted">网络权限</dt>
          <dd class="m-0">请求访问网络</dd>
        </div>
      </dl>
    </details>

    <AppAlert
      v-if="decisionError"
      variant="danger"
      title="审批提交失败"
      :description="decisionError"
    />

    <p
      v-if="approval.state === CodexApprovalState.Pending && !canApprove"
      class="m-0 text-xs text-ink-muted"
    >
      当前账号仅可查看审批。
    </p>
    <p
      v-else-if="canDecide && !canGrant && hasGrantOptions"
      class="m-0 text-xs text-ink-muted"
    >
      当前账号缺少批准该请求所需的权限，仅可拒绝、取消或查看。
    </p>

    <footer class="flex flex-wrap items-center justify-end gap-2">
      <span
        v-if="approvalStateMessage"
        class="mr-auto text-xs font-medium"
        :class="approvalStateTone"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <span v-if="decisionDescription">{{ decisionDescription }} · </span>
        {{ approvalStateMessage }}
      </span>

      <BaseButton
        v-if="
          approval.state === CodexApprovalState.DeliveryFailed &&
          approval.decision &&
          canSubmit(approval.decision)
        "
        size="sm"
        variant="secondary"
        :disabled="submitting"
        @click="requestDecision(approval.decision)"
        >重新核对并交付</BaseButton
      >

      <BaseButton
        v-if="canDecide && allows(CodexApprovalDecision.Decline)"
        size="sm"
        variant="secondary"
        :disabled="submitting"
        @click="requestDecision(CodexApprovalDecision.Decline)"
      >
        拒绝
      </BaseButton>
      <BaseButton
        v-if="canDecide && allows(CodexApprovalDecision.Cancel)"
        size="sm"
        variant="ghost"
        :disabled="submitting"
        @click="requestDecision(CodexApprovalDecision.Cancel)"
      >
        取消本轮
      </BaseButton>

      <!-- V06: 缺少权限的批准动作不出现；单次与会话级清晰区分 -->
      <BaseButton
        v-if="canDecide && canGrant && allows(CodexApprovalDecision.Accept)"
        size="sm"
        :loading="submitting && activeDecision === CodexApprovalDecision.Accept"
        :disabled="submitting"
        @click="requestDecision(CodexApprovalDecision.Accept)"
      >
        {{
          approval.risk_level === CodexApprovalRiskLevel.High
            ? '验证并允许一次'
            : '仅允许这一次'
        }}
      </BaseButton>
      <BaseButton
        v-if="
          canDecide &&
          canGrant &&
          allows(CodexApprovalDecision.AcceptForSession)
        "
        size="sm"
        variant="secondary"
        :loading="
          submitting &&
          activeDecision === CodexApprovalDecision.AcceptForSession
        "
        :disabled="submitting"
        @click="requestDecision(CodexApprovalDecision.AcceptForSession)"
      >
        本会话同类允许
      </BaseButton>
      <BaseButton
        v-if="
          canDecide &&
          canGrant &&
          allows(CodexApprovalDecision.AcceptWithExecpolicyAmendment)
        "
        size="sm"
        variant="secondary"
        :loading="
          submitting &&
          activeDecision === CodexApprovalDecision.AcceptWithExecpolicyAmendment
        "
        :disabled="submitting"
        @click="
          requestDecision(CodexApprovalDecision.AcceptWithExecpolicyAmendment)
        "
      >
        应用命令策略
      </BaseButton>
      <BaseButton
        v-if="
          canDecide &&
          canGrant &&
          allows(CodexApprovalDecision.ApplyNetworkPolicyAmendment)
        "
        size="sm"
        variant="secondary"
        :loading="
          submitting &&
          activeDecision === CodexApprovalDecision.ApplyNetworkPolicyAmendment
        "
        :disabled="submitting"
        @click="
          requestDecision(CodexApprovalDecision.ApplyNetworkPolicyAmendment)
        "
      >
        应用网络策略
      </BaseButton>
    </footer>

    <BaseModal :open="stepUpOpen" title="增强验证" @close="closeStepUp">
      <form class="grid gap-4" @submit.prevent="submitStepUp">
        <BaseInput
          v-model="stepUpPassword"
          type="password"
          autocomplete="current-password"
          label="账号密码"
        />
        <AppAlert
          v-if="stepUpError"
          variant="danger"
          title="验证失败"
          :description="stepUpError"
        />
        <div class="flex justify-end gap-2">
          <BaseButton type="button" variant="secondary" @click="closeStepUp">
            取消
          </BaseButton>
          <BaseButton
            type="submit"
            :loading="stepUpSubmitting"
            :disabled="stepUpSubmitting || !stepUpPassword"
          >
            确认
          </BaseButton>
        </div>
      </form>
    </BaseModal>
  </article>
</template>

<script setup lang="ts">
import {
  CodexApprovalDecision,
  CodexApprovalDecisionState,
  CodexApprovalKind,
  CodexApprovalRiskLevel,
  CodexApprovalState,
  type CodexApproval,
} from '~/types/codex-approval'
import { AuthScope, AuthStepUpPurpose } from '~/types/auth'

const APPROVAL_ACTION_LABELS: Readonly<Record<string, string>> = {
  read: '读取文件',
  listFiles: '扫描目录',
  search: '搜索内容',
  unknown: '执行命令',
}

const FILE_CHANGE_LABELS: Readonly<Record<string, string>> = {
  added: '新建',
  modified: '修改',
  deleted: '删除',
  renamed: '重命名',
}

const props = withDefaults(
  defineProps<{
    approval: CodexApproval
    compact?: boolean
  }>(),
  {
    compact: false,
  },
)

const fileChangeLabel = (kind: string): string =>
  FILE_CHANGE_LABELS[kind] ?? kind
const approvalStore = useCodexApprovalsStore()
const authStore = useAuthStore()
const stepUpOpen = ref(false)
const stepUpPassword = ref('')
const stepUpError = ref('')
const stepUpSubmitting = ref(false)
const stepUpDecision = ref(CodexApprovalDecision.Accept)
const activeDecision = ref<CodexApprovalDecision | null>(null)

const decisionState = computed(
  () =>
    approvalStore.decisionStateById[props.approval.approval_id] ??
    CodexApprovalDecisionState.Idle,
)
const submitting = computed(
  () => decisionState.value === CodexApprovalDecisionState.Submitting,
)
const decisionAcknowledged = computed(
  () => decisionState.value === CodexApprovalDecisionState.Acknowledged,
)
const canApprove = computed(() => authStore.canScope(AuthScope.CodexApprove))
const canDecide = computed(
  () =>
    canApprove.value &&
    props.approval.state === CodexApprovalState.Pending &&
    !decisionAcknowledged.value,
)
const submissionError = ref('')
const decisionError = computed(
  () =>
    submissionError.value ||
    (decisionState.value === CodexApprovalDecisionState.Failed
      ? approvalStore.decisionErrorById[props.approval.approval_id]
      : '') ||
    '',
)
const riskTone = computed(() =>
  props.approval.risk_level === CodexApprovalRiskLevel.High
    ? 'warning'
    : 'neutral',
)
const kindLabel = computed(() => {
  if (props.approval.approval_kind === CodexApprovalKind.Command) {
    return '命令审批'
  }
  if (props.approval.approval_kind === CodexApprovalKind.FileChange) {
    return '文件变更审批'
  }
  return '权限审批'
})
const riskLabel = computed(() => {
  if (props.approval.risk_level === CodexApprovalRiskLevel.High)
    return '增强验证'
  return commandSummary.value?.read_only ? '只读' : '常规'
})
const commandSummary = computed(() =>
  props.approval.approval_kind === CodexApprovalKind.Command
    ? props.approval.display_summary
    : null,
)
const fileChangeSummary = computed(() =>
  props.approval.approval_kind === CodexApprovalKind.FileChange
    ? props.approval.display_summary
    : null,
)
const permissionsSummary = computed(() =>
  props.approval.approval_kind === CodexApprovalKind.Permissions
    ? props.approval.display_summary
    : null,
)

const scopeSummaryText = computed(() => {
  if (commandSummary.value) {
    const cmd =
      commandSummary.value.command_summary ||
      commandSummary.value.command ||
      commandSummary.value.command_actions[0]?.command ||
      ''
    return cmd.replace(/\s+/g, ' ').trim()
  }
  if (fileChangeSummary.value) {
    const paths = fileChangeSummary.value.file_changes.map((c) => c.path)
    if (!paths.length) return fileChangeSummary.value.file_scope.join('、')
    return paths.length === 1
      ? paths[0]!
      : `${paths[0]} 等 ${paths.length} 个文件`
  }
  if (permissionsSummary.value) {
    const parts = [...permissionsSummary.value.permission_names]
    if (permissionsSummary.value.network_requested) parts.push('网络访问')
    if (permissionsSummary.value.extra_root_requested)
      parts.push('扩展目录访问')
    return parts.join('、')
  }
  return ''
})

const hasExpandableDetails = computed(() => {
  if (commandSummary.value) {
    return Boolean(
      commandSummary.value.command ||
      commandSummary.value.working_directory ||
      commandSummary.value.command_actions.length,
    )
  }
  if (fileChangeSummary.value) {
    return Boolean(
      fileChangeSummary.value.file_changes.length ||
      fileChangeSummary.value.file_scope.length,
    )
  }
  if (permissionsSummary.value) {
    return Boolean(
      permissionsSummary.value.permission_names.length ||
      permissionsSummary.value.network_requested ||
      permissionsSummary.value.extra_root_requested,
    )
  }
  return false
})

const hasGrantOptions = computed(() =>
  [
    CodexApprovalDecision.Accept,
    CodexApprovalDecision.AcceptForSession,
    CodexApprovalDecision.AcceptWithExecpolicyAmendment,
    CodexApprovalDecision.ApplyNetworkPolicyAmendment,
  ].some((decision) => allows(decision)),
)

const canGrant = computed(() => {
  const requiredScopes = new Set<AuthScope>([AuthScope.CodexApprove])
  switch (props.approval.approval_kind) {
    case CodexApprovalKind.Command:
      requiredScopes.add(AuthScope.CodexTerminal)
      break
    case CodexApprovalKind.FileChange:
      requiredScopes.add(AuthScope.CodexFiles)
      break
    case CodexApprovalKind.Permissions:
      if (props.approval.display_summary.network_requested) {
        requiredScopes.add(AuthScope.CodexNetwork)
      }
      if (props.approval.display_summary.extra_root_requested) {
        requiredScopes.add(AuthScope.CodexFullAccess)
      }
      break
  }
  return [...requiredScopes].every((scope) => authStore.canScope(scope))
})

const actionLabel = (actionType: string): string =>
  APPROVAL_ACTION_LABELS[actionType] ?? actionType

const allows = (decision: CodexApprovalDecision): boolean =>
  props.approval.display_summary.allowed_actions.includes(decision)

const decisionDescription = computed(() => {
  switch (props.approval.decision) {
    case CodexApprovalDecision.Accept:
      return '允许一次'
    case CodexApprovalDecision.AcceptForSession:
      return '本会话同类允许'
    case CodexApprovalDecision.AcceptWithExecpolicyAmendment:
      return '应用命令策略'
    case CodexApprovalDecision.ApplyNetworkPolicyAmendment:
      return '应用网络策略'
    case CodexApprovalDecision.Decline:
      return '拒绝'
    case CodexApprovalDecision.Cancel:
      return '取消本轮'
    default:
      return ''
  }
})
const approvalStateMessage = computed(() => {
  switch (props.approval.state) {
    case CodexApprovalState.Claimed:
      return '决策已提交，正在等待本机确认应用（尚未生效）。'
    case CodexApprovalState.DeliveryFailed:
      return '决策已记录但未确认交付。可重新核对；原请求失效时请返回会话触发新审批。'
    case CodexApprovalState.Applied:
      return '本机已确认应用审批决策；实际结果以工具输出为准。'
    case CodexApprovalState.Expired:
      return '审批已过期。'
    case CodexApprovalState.Cancelled:
      return '审批已取消。'
    case CodexApprovalState.Pending:
      return submitting.value
        ? '正在提交决策…'
        : decisionAcknowledged.value
          ? '决策已提交，正在等待本机确认。'
          : ''
  }
  return ''
})

const approvalStateTone = computed(() =>
  props.approval.state === CodexApprovalState.DeliveryFailed
    ? 'text-danger'
    : props.approval.state === CodexApprovalState.Claimed
      ? 'text-warning'
      : 'text-accent',
)

const needsGrant = (decision: CodexApprovalDecision) =>
  decision !== CodexApprovalDecision.Decline &&
  decision !== CodexApprovalDecision.Cancel

const canSubmit = (decision: CodexApprovalDecision): boolean => {
  if (!canApprove.value || (needsGrant(decision) && !canGrant.value))
    return false
  if (props.approval.state === CodexApprovalState.DeliveryFailed) {
    return decision === props.approval.decision && !submitting.value
  }
  return canDecide.value && allows(decision)
}

const requestDecision = async (
  decision: CodexApprovalDecision,
): Promise<void> => {
  if (
    submitting.value ||
    stepUpOpen.value ||
    stepUpSubmitting.value ||
    !canSubmit(decision)
  )
    return
  submissionError.value = ''
  if (
    needsGrant(decision) &&
    props.approval.risk_level === CodexApprovalRiskLevel.High
  ) {
    stepUpDecision.value = decision
    stepUpOpen.value = true
    stepUpPassword.value = ''
    stepUpError.value = ''
    return
  }
  activeDecision.value = decision
  try {
    await approvalStore.decide(props.approval, decision)
  } catch (error) {
    submissionError.value =
      error instanceof Error ? error.message : '审批提交失败，请重新核对。'
  } finally {
    activeDecision.value = null
  }
}

let challenge = 0
const closeStepUp = (): void => {
  challenge++
  stepUpOpen.value = false
  stepUpPassword.value = ''
  stepUpError.value = ''
}

const submitStepUp = async (): Promise<void> => {
  const decision = stepUpDecision.value
  if (
    !stepUpOpen.value ||
    stepUpSubmitting.value ||
    submitting.value ||
    !canSubmit(decision)
  )
    return
  const request = challenge
  const approval = props.approval
  stepUpSubmitting.value = true
  stepUpError.value = ''
  try {
    const grant = await authStore.issueStepUpGrant(
      stepUpPassword.value,
      AuthStepUpPurpose.CodexHighRiskApproval,
    )
    if (request !== challenge || !canSubmit(decision) || submitting.value)
      return
    activeDecision.value = decision
    await approvalStore.decide(approval, decision, grant)
    closeStepUp()
  } catch (error) {
    if (request !== challenge) return
    stepUpError.value =
      error instanceof Error ? error.message : '增强验证失败。'
  } finally {
    stepUpSubmitting.value = false
    activeDecision.value = null
  }
}

watch(
  () =>
    [
      props.approval.approval_id,
      props.approval.version,
      props.approval.state,
      props.approval.payload_digest,
      canGrant.value,
    ] as const,
  (current, previous) => {
    if (current.some((value, index) => value !== previous[index])) {
      closeStepUp()
      submissionError.value = ''
    }
  },
  { flush: 'sync' },
)
onBeforeUnmount(closeStepUp)
</script>
