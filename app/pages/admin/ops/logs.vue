<template>
  <PageContainer
    eyebrow="运维控制面"
    title="日志查询"
    description="统一检索系统结构化运行日志与安全防护审计事件，支持按级别、事件分类及链路标识追踪。"
  >
    <AppAlert
      v-if="message && messageVariant !== 'info'"
      :variant="messageVariant"
      title="日志查询"
      :description="message"
    />

    <AdminCard title="运行日志">
      <template #headerActions>
        <BaseBadge tone="neutral">{{ records.length }} 条日志</BaseBadge>
      </template>

      <form class="admin-toolbar" @submit.prevent="loadLogs">
        <BaseSelect v-model="level" label="级别" :options="LOG_LEVEL_OPTIONS" />
        <BaseSelect
          v-model="eventKind"
          label="事件类型"
          :options="LOG_EVENT_KIND_OPTIONS"
        />
        <BaseInput
          v-model="requestId"
          label="request_id"
          placeholder="请求链路 ID"
        />
        <BaseInput
          v-model="traceId"
          label="trace_id"
          placeholder="分布式追踪 ID"
        />
        <BaseButton type="submit" :loading="loading">查询日志</BaseButton>
        <BaseButton
          type="button"
          variant="secondary"
          :loading="loading"
          @click="loadSecurityEvents"
        >
          查询安全事件
        </BaseButton>
        <BaseButton
          v-if="level || eventKind || requestId || traceId"
          type="button"
          variant="ghost"
          :disabled="loading"
          @click="resetFilters"
        >
          重置
        </BaseButton>
      </form>

      <AdminTable>
        <thead>
          <tr>
            <th>时间</th>
            <th>级别</th>
            <th>事件</th>
            <th>消息</th>
            <th>Trace</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="record in records" :key="record.event_id">
            <td
              class="whitespace-nowrap text-xs text-ink-muted tabular-nums"
              :title="record.occurred_at"
            >
              {{ formatDateTime(record.occurred_at) }}
            </td>
            <td>
              <BaseBadge :tone="logLevelTone(record.level)">
                {{ record.level }}
              </BaseBadge>
            </td>
            <td class="font-mono text-xs">{{ record.event_kind }}</td>
            <td class="max-w-lg text-[0.8125rem] leading-relaxed break-words">
              {{ record.message }}
            </td>
            <td class="font-mono text-xs break-words text-ink-muted">
              {{ record.trace_id || '无' }}
            </td>
          </tr>
          <tr v-if="!records.length">
            <td colspan="5" class="!py-10 !text-center text-sm text-ink-muted">
              {{ loading ? '正在读取运行日志…' : '暂无日志记录' }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
    </AdminCard>

    <AdminCard
      title="安全事件"
      description="展示触发安全策略、访问限流或异常拦截的结构化事件记录。"
    >
      <template #headerActions>
        <BaseBadge tone="neutral"
          >{{ securityEvents.length }} 条安全事件</BaseBadge
        >
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>时间</th>
            <th>类型</th>
            <th>级别</th>
            <th>决策</th>
            <th>IP 摘要</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="event in securityEvents" :key="event.event_id">
            <td
              class="whitespace-nowrap text-xs text-ink-muted tabular-nums"
              :title="event.occurred_at"
            >
              {{ formatDateTime(event.occurred_at) }}
            </td>
            <td class="font-mono text-xs font-medium text-ink">
              {{ event.security_event.header.event_type }}
            </td>
            <td>
              <BaseBadge tone="warning">
                {{ event.security_event.header.severity }}
              </BaseBadge>
            </td>
            <td class="font-mono text-xs">
              {{ event.security_event.header.decision }}
            </td>
            <td class="font-mono text-xs break-words text-ink-muted">
              {{ event.security_event.header.ip_digest || '无' }}
            </td>
          </tr>
          <tr v-if="!securityEvents.length">
            <td colspan="5" class="!py-8 !text-center text-sm text-ink-muted">
              {{
                loading
                  ? '正在读取安全事件…'
                  : '暂无安全事件（可点击上方「查询安全事件」加载）'
              }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
    </AdminCard>
  </PageContainer>
</template>

<script setup lang="ts">
import type {
  AdminLogRecordPayload,
  AdminSecurityEventPayload,
} from '~/types/admin-ops'
import { LogEventKind, LogLevel } from '~/types/admin-ops'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'
import { RuntimeFeatureFlag } from '~/types/app'

const LOGS_PAGE_TITLE = '日志查询'
const LOG_LEVEL_OPTIONS = [
  { value: '', label: '全部级别' },
  ...Object.values(LogLevel).map((value) => ({ value, label: value })),
]
const LOG_EVENT_KIND_OPTIONS = [
  { value: '', label: '全部事件' },
  ...Object.values(LogEventKind).map((value) => ({ value, label: value })),
]

definePageMeta({
  title: LOGS_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.SystemRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.OpsOnly,
  requiredRuntimeFlag: RuntimeFeatureFlag.AdminOps,
})

const client = createAdminOpsClient()
const records = ref<AdminLogRecordPayload[]>([])
const securityEvents = ref<AdminSecurityEventPayload[]>([])
const level = ref('')
const eventKind = ref('')
const requestId = ref('')
const traceId = ref('')
const loading = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const formatDateTime = (iso: string) => {
  const parsed = Date.parse(iso)
  if (Number.isNaN(parsed)) return iso
  return new Date(parsed).toLocaleString('zh-CN', { hour12: false })
}

const logLevelTone = (recordLevel: LogLevel) => {
  if (recordLevel === LogLevel.Error || recordLevel === LogLevel.Critical) {
    return 'danger'
  }

  if (recordLevel === LogLevel.Warning) {
    return 'warning'
  }

  return 'neutral'
}

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '日志接口调用失败。'
  messageVariant.value = 'danger'
}

const loadLogs = async () => {
  loading.value = true

  try {
    const result = await client.logs.records({
      level: level.value as LogLevel | '',
      event_kind: eventKind.value as LogEventKind | '',
      request_id: requestId.value,
      trace_id: traceId.value,
    })
    records.value = result.records
    message.value = `读取 ${records.value.length} 条日志。`
    messageVariant.value = 'info'
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const resetFilters = async () => {
  level.value = ''
  eventKind.value = ''
  requestId.value = ''
  traceId.value = ''
  await loadLogs()
}

const loadSecurityEvents = async () => {
  loading.value = true

  try {
    const result = await client.logs.securityEvents()
    securityEvents.value = result.events
    message.value = `读取 ${securityEvents.value.length} 条安全事件。`
    messageVariant.value = 'info'
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadLogs()
})
</script>
