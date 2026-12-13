<template>
  <PageContainer
    eyebrow="业务后台"
    title="业务审计"
    description="检索后台身份变更、权限授予与关键业务操作审计流水，支持多维条件组合过滤。"
  >
    <template #actions>
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="loading"
        @click="loadAuditEvents"
      >
        <RefreshCw class="size-3.5" aria-hidden="true" />
        <span>刷新</span>
      </BaseButton>
    </template>

    <AppAlert
      v-if="message && messageVariant !== 'info'"
      :variant="messageVariant"
      title="查询提示"
      :description="message"
    />

    <AdminCard
      title="筛选条件"
      description="按操作主体、动作类型、目标对象或时间区间定位审计事件。"
    >
      <form class="admin-toolbar" @submit.prevent="searchAuditEvents">
        <BaseInput
          v-model="actorSubjectId"
          label="操作人主体"
          placeholder="输入 subject_id"
        />
        <BaseSelect
          v-model="action"
          label="动作"
          :options="AUDIT_ACTION_OPTIONS"
        />
        <BaseInput
          v-model="targetKind"
          label="目标类型"
          placeholder="例如：user / role"
        />
        <BaseInput
          v-model="targetId"
          label="目标标识"
          placeholder="输入目标 ID"
        />
        <label class="base-field grid min-w-0 gap-1.5">
          <span class="text-[0.8125rem] font-medium text-ink">开始时间</span>
          <input
            v-model="occurredFrom"
            class="min-h-10 w-full min-w-0 px-3 text-[0.875rem] transition-[border-color,box-shadow] outline-none hover:border-line-strong focus:border-primary focus:ring-[3px] focus:ring-primary/12"
            type="datetime-local"
          />
        </label>
        <label class="base-field grid min-w-0 gap-1.5">
          <span class="text-[0.8125rem] font-medium text-ink">结束时间</span>
          <input
            v-model="occurredTo"
            class="min-h-10 w-full min-w-0 px-3 text-[0.875rem] transition-[border-color,box-shadow] outline-none hover:border-line-strong focus:border-primary focus:ring-[3px] focus:ring-primary/12"
            type="datetime-local"
          />
        </label>
        <BaseButton type="submit" :loading="loading">查询</BaseButton>
        <BaseButton
          v-if="hasActiveFilters"
          type="button"
          variant="ghost"
          :disabled="loading"
          @click="resetFilters"
        >
          重置
        </BaseButton>
      </form>
    </AdminCard>

    <AdminCard title="审计事件流水">
      <template #headerActions>
        <BaseBadge tone="neutral">共 {{ total }} 条事件</BaseBadge>
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>时间</th>
            <th>动作</th>
            <th>操作人</th>
            <th>目标</th>
            <th>结果</th>
            <th>摘要</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="event in events" :key="event.event_id">
            <td
              class="whitespace-nowrap text-xs text-ink-muted tabular-nums"
              :title="event.occurred_at"
            >
              {{ formatDateTime(event.occurred_at) }}
            </td>
            <td>
              <span class="inline-flex flex-col gap-0.5">
                <span class="text-xs font-semibold text-ink">
                  {{ actionLabel(event.action) }}
                </span>
                <span class="font-mono text-[0.7rem] text-ink-muted">
                  {{ event.action }}
                </span>
              </span>
            </td>
            <td class="font-mono text-xs break-words">
              {{ event.actor_subject_id }}
            </td>
            <td class="font-mono text-xs break-words">
              <span
                class="inline-flex items-center rounded-md border border-line bg-surface-muted/70 px-2 py-0.5"
              >
                {{ event.target_kind }}:{{ event.target_id }}
              </span>
            </td>
            <td>
              <BaseBadge
                :tone="
                  event.result === AdminAuditResult.Success
                    ? 'success'
                    : 'danger'
                "
              >
                {{ event.result }}
              </BaseBadge>
            </td>
            <td class="max-w-md text-[0.8125rem] leading-relaxed">
              {{ event.summary }}
            </td>
          </tr>
          <tr v-if="!events.length">
            <td colspan="6" class="!py-10 !text-center text-sm text-ink-muted">
              {{ loading ? '正在加载审计事件…' : '暂无审计事件' }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
      <AdminPagination
        :total="total"
        :page-size="ADMIN_AUDIT_DEFAULT_PAGE_SIZE"
        :offset="offset"
        :disabled="loading"
        @change="changePage"
      />
    </AdminCard>
  </PageContainer>
</template>

<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import type { AdminAuditEventPayload } from '~/types/admin-audit'
import {
  ADMIN_AUDIT_DEFAULT_PAGE_SIZE,
  AdminAuditAction,
  AdminAuditResult,
} from '~/types/admin-audit'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'

const AUDIT_PAGE_TITLE = '业务审计'
const DATE_TIME_LOCAL_SEPARATOR = 'T'
const ISO_TIME_SEPARATOR = 'T'
const AUDIT_ACTION_LABELS: Record<string, string> = {
  [AdminAuditAction.UserCreated]: '用户创建',
  [AdminAuditAction.UserUpdated]: '用户更新',
  [AdminAuditAction.UserDisabled]: '用户停用',
  [AdminAuditAction.UserEnabled]: '用户启用',
  [AdminAuditAction.PasswordReset]: '密码重置',
  [AdminAuditAction.RoleAssigned]: '角色分配',
}
const AUDIT_ACTION_OPTIONS = [
  { value: '', label: '全部动作' },
  { value: AdminAuditAction.UserCreated, label: '用户创建' },
  { value: AdminAuditAction.UserUpdated, label: '用户更新' },
  { value: AdminAuditAction.UserDisabled, label: '用户停用' },
  { value: AdminAuditAction.UserEnabled, label: '用户启用' },
  { value: AdminAuditAction.PasswordReset, label: '密码重置' },
  { value: AdminAuditAction.RoleAssigned, label: '角色分配' },
]

definePageMeta({
  title: AUDIT_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.AuthRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.BusinessAdmin,
})

const client = createAdminAuditClient()
const events = ref<AdminAuditEventPayload[]>([])
const actorSubjectId = ref('')
const action = ref('')
const targetKind = ref('')
const targetId = ref('')
const occurredFrom = ref('')
const occurredTo = ref('')
const total = ref(0)
const offset = ref(0)
const loading = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const hasActiveFilters = computed(() =>
  Boolean(
    actorSubjectId.value ||
    action.value ||
    targetKind.value ||
    targetId.value ||
    occurredFrom.value ||
    occurredTo.value,
  ),
)

const actionLabel = (code: string) => AUDIT_ACTION_LABELS[code] || code

const formatDateTime = (iso: string) => {
  const parsed = Date.parse(iso)
  if (Number.isNaN(parsed)) return iso
  return new Date(parsed).toLocaleString('zh-CN', { hour12: false })
}

const toIsoDateTime = (value: string) => {
  return value
    ? value.replace(DATE_TIME_LOCAL_SEPARATOR, ISO_TIME_SEPARATOR)
    : ''
}

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '审计接口调用失败。'
  messageVariant.value = 'danger'
}

const loadAuditEvents = async () => {
  loading.value = true

  try {
    const page = await client.list({
      actor_subject_id: actorSubjectId.value,
      action: action.value as AdminAuditAction | '',
      target_kind: targetKind.value,
      target_id: targetId.value,
      occurred_from: toIsoDateTime(occurredFrom.value),
      occurred_to: toIsoDateTime(occurredTo.value),
      offset: offset.value,
    })
    events.value = page.events
    total.value = page.total
    message.value = `共 ${page.total} 条审计事件。`
    messageVariant.value = 'info'
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const searchAuditEvents = async () => {
  offset.value = 0
  await loadAuditEvents()
}

const resetFilters = async () => {
  actorSubjectId.value = ''
  action.value = ''
  targetKind.value = ''
  targetId.value = ''
  occurredFrom.value = ''
  occurredTo.value = ''
  offset.value = 0
  await loadAuditEvents()
}

const changePage = async (nextOffset: number) => {
  offset.value = nextOffset
  await loadAuditEvents()
}

onMounted(() => {
  void loadAuditEvents()
})
</script>
