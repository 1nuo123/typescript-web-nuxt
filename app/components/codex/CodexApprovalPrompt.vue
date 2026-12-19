<template>
  <aside
    class="codex-approval-prompt mx-auto grid min-h-0 max-h-[min(42dvh,24rem)] gap-2 overflow-y-auto overscroll-contain rounded-xl border border-warning/30 bg-warning-soft/55 p-3 text-sm"
    role="region"
    aria-label="待处理审批"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="inline-flex items-center gap-1.5 font-semibold text-warning">
        <ShieldAlert class="size-4 shrink-0" aria-hidden="true" />
        {{ totalCount }} 项审批等待处理
      </span>
      <div class="flex items-center gap-2">
        <button
          v-if="remainingCount > 0"
          type="button"
          class="min-h-8 rounded-md px-2 text-xs font-medium text-ink-muted hover:bg-surface/70 hover:text-ink"
          :aria-expanded="showOthers"
          @click="showOthers = !showOthers"
        >
          {{ showOthers ? '收起其余审批' : `展开其余 ${remainingCount} 项` }}
        </button>
        <BaseButton
          v-if="authStore.canScope(AuthScope.CodexApprove)"
          size="sm"
          variant="secondary"
          class="shrink-0"
          @click="$emit('open')"
        >
          审批中心
        </BaseButton>
      </div>
    </div>

    <!-- V06: 就近展示首项审批的操作对象、原因、范围与受权决策动作 -->
    <CodexApprovalCard
      v-if="primaryApproval"
      :key="primaryApproval.approval_id"
      :approval="primaryApproval"
      compact
    />

    <div v-if="showOthers && otherApprovals.length" class="grid gap-2">
      <CodexApprovalCard
        v-for="approval in otherApprovals"
        :key="approval.approval_id"
        :approval="approval"
        compact
      />
    </div>
  </aside>
</template>

<script setup lang="ts">
import { ShieldAlert } from '@lucide/vue'
import { AuthScope } from '~/types/auth'
import type { CodexApproval } from '~/types/codex-approval'

/** V06: 提示区占据独立布局行不遮挡消息，就近展示首项摘要并复用既有审批卡片权限与决策边界。 */
const props = withDefaults(
  defineProps<{
    count?: number
    approvals?: CodexApproval[]
  }>(),
  {
    count: 0,
    approvals: () => [],
  },
)

defineEmits<{
  open: []
}>()

const authStore = useAuthStore()
const showOthers = ref(false)
const primaryApproval = computed(() => props.approvals[0] ?? null)
const otherApprovals = computed(() => props.approvals.slice(1))
const totalCount = computed(() =>
  props.approvals.length > 0 ? props.approvals.length : props.count,
)
const remainingCount = computed(() => otherApprovals.value.length)
</script>
