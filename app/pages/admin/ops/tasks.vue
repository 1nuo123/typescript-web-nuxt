<template>
  <PageContainer
    eyebrow="运维控制面"
    title="任务管理"
    description="观测异步任务调度运行时、任务注册清单与历史执行轨迹，并支持按权限手工派发任务。"
  >
    <AppAlert
      v-if="message"
      :variant="messageVariant"
      title="任务接口"
      :description="message"
    />

    <section
      class="grid grid-cols-1 gap-4 lg:grid-cols-12"
      aria-label="任务状态"
    >
      <AdminCard
        tag="article"
        :span="canDispatch ? 6 : 12"
        title="运行时状态"
        description="当前异步任务引擎、队列传输后端及 Worker 消费开关。"
      >
        <template #headerActions>
          <BaseBadge
            v-if="runtime"
            :tone="runtime.worker_enabled ? 'success' : 'warning'"
          >
            {{ runtime.worker_enabled ? 'Worker 启用' : 'Worker 停用' }}
          </BaseBadge>
        </template>

        <dl
          v-if="runtime"
          class="m-0 grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs max-sm:grid-cols-1"
        >
          <div class="grid gap-1">
            <dt class="text-ink-muted">任务后端 / 模式</dt>
            <dd class="m-0 font-mono font-semibold text-ink">
              {{ runtime.task_backend }} · {{ runtime.task_runtime_mode }}
            </dd>
          </div>
          <div class="grid gap-1">
            <dt class="text-ink-muted">传输层</dt>
            <dd class="m-0 font-mono font-semibold text-ink">
              {{ runtime.transport_backend }}
            </dd>
          </div>
          <div class="grid gap-1">
            <dt class="text-ink-muted">默认任务类型</dt>
            <dd class="m-0 font-mono text-ink">
              {{ runtime.default_job_kind }}
            </dd>
          </div>
          <div class="grid gap-1">
            <dt class="text-ink-muted">默认重试上限</dt>
            <dd class="m-0 font-semibold text-ink tabular-nums">
              {{ runtime.default_retry_limit }} 次
            </dd>
          </div>
        </dl>
        <p v-else class="m-0 text-sm text-ink-muted">{{ runtimeSummary }}</p>

        <div>
          <BaseButton
            size="sm"
            variant="secondary"
            :loading="loading"
            @click="loadRuntime"
          >
            读取运行时
          </BaseButton>
        </div>
      </AdminCard>

      <AdminCard
        v-if="canDispatch"
        tag="article"
        :span="6"
        title="派发任务"
        description="向任务队列投递指定类型与 JSON 参数的执行请求。"
      >
        <template #headerActions>
          <BaseButton size="sm" variant="ghost" @click="formatPayloadJson">
            格式化 JSON
          </BaseButton>
        </template>

        <BaseInput
          v-model="jobKind"
          label="任务类型"
          placeholder="输入已注册的 job_kind"
        />
        <label class="base-field grid min-w-0 gap-1.5">
          <span class="text-[0.8125rem] font-medium text-ink">
            任务 JSON payload
          </span>
          <textarea
            v-model="payloadJson"
            class="min-h-28 w-full min-w-0 resize-y rounded-lg border border-line-strong/85 bg-surface p-3 font-mono text-xs leading-relaxed text-ink shadow-[0_1px_2px_rgb(16_24_40/0.03)] transition-[border-color,box-shadow] outline-none hover:border-line-strong focus:border-primary focus:ring-[3px] focus:ring-primary/12"
          />
        </label>
        <div class="flex flex-wrap items-center gap-3">
          <BaseButton :loading="saving" @click="dispatchTask">派发</BaseButton>
        </div>

        <div
          v-if="dispatchResult"
          class="grid gap-1 rounded-xl border border-line bg-surface-muted/45 px-3.5 py-2.5 text-xs text-ink-muted"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span>
              最近派发：<code class="font-mono text-ink">{{
                dispatchResult.task_id
              }}</code>
            </span>
            <BaseBadge
              :tone="dispatchResult.dispatched ? 'success' : 'warning'"
            >
              {{ dispatchResult.dispatched ? '已派发' : '未派发' }}
            </BaseBadge>
          </div>
          <span>
            状态：{{ dispatchResult.execution_status }} · 队列：{{
              dispatchResult.backend
            }}:{{ dispatchResult.queue_name }}
          </span>
        </div>
      </AdminCard>
    </section>

    <AdminCard title="执行记录">
      <template #headerActions>
        <BaseBadge tone="neutral">{{ executions.length }} 条记录</BaseBadge>
      </template>

      <form class="admin-toolbar" @submit.prevent="loadExecutions">
        <BaseSelect
          v-model="status"
          label="状态"
          :options="EXECUTION_STATUS_OPTIONS"
        />
        <BaseInput
          v-model="jobKindFilter"
          label="任务类型"
          placeholder="按 job_kind 过滤"
        />
        <BaseButton type="submit" :loading="loading">查询</BaseButton>
        <BaseButton
          type="button"
          variant="secondary"
          :loading="loading"
          @click="loadRegistrations"
        >
          查询注册
        </BaseButton>
      </form>
      <AdminTable>
        <thead>
          <tr>
            <th>任务 ID</th>
            <th>类型</th>
            <th>状态</th>
            <th>阶段</th>
            <th>后端队列</th>
            <th>Trace</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="record in executions" :key="record.record_id">
            <td class="font-mono text-xs break-words">{{ record.task_id }}</td>
            <td class="font-mono text-xs font-medium text-ink">
              {{ record.job_kind }}
            </td>
            <td>
              <BaseBadge :tone="executionStatusTone(record.runtime.status)">
                {{ record.runtime.status }}
              </BaseBadge>
            </td>
            <td class="text-xs">{{ record.runtime.stage }}</td>
            <td class="font-mono text-xs text-ink-muted">
              {{ record.backend }}:{{ record.queue_name }}
            </td>
            <td class="font-mono text-xs break-words text-ink-muted">
              {{ record.trace_id || '无' }}
            </td>
          </tr>
          <tr v-if="!executions.length">
            <td colspan="6" class="!py-10 !text-center text-sm text-ink-muted">
              {{ loading ? '正在读取执行记录…' : '暂无执行记录' }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
    </AdminCard>

    <AdminCard
      title="任务注册清单"
      description="展示当前代码库已注册的任务处理器与运行时激活状态。"
    >
      <template #headerActions>
        <BaseBadge tone="neutral">{{ registrations.length }} 项注册</BaseBadge>
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>任务名</th>
            <th>任务类型</th>
            <th>注册后端</th>
            <th>队列</th>
            <th>当前可用</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in registrations" :key="item.task_name">
            <td class="font-mono text-xs font-semibold text-ink">
              {{ item.task_name }}
            </td>
            <td class="font-mono text-xs">{{ item.job_kind }}</td>
            <td class="font-mono text-xs text-ink-muted">
              {{ item.registration_backend }}
            </td>
            <td class="font-mono text-xs text-ink-muted">
              {{ item.queue_name || '无' }}
            </td>
            <td>
              <BaseBadge
                :tone="item.active_for_current_runtime ? 'success' : 'neutral'"
              >
                {{ item.active_for_current_runtime ? '是' : '否' }}
              </BaseBadge>
            </td>
          </tr>
          <tr v-if="!registrations.length">
            <td colspan="5" class="!py-8 !text-center text-sm text-ink-muted">
              点击上方「查询注册」读取当前已注册任务清单
            </td>
          </tr>
        </tbody>
      </AdminTable>
    </AdminCard>
  </PageContainer>
</template>

<script setup lang="ts">
import type {
  AdminTaskDispatchResultPayload,
  AdminTaskExecutionRecordPayload,
  AdminTaskRegistrationPayload,
  AdminTaskRuntimePayload,
} from '~/types/admin-ops'
import { TaskExecutionStatus } from '~/types/admin-ops'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'
import { RuntimeFeatureFlag } from '~/types/app'

const TASKS_PAGE_TITLE = '任务管理'
const DEFAULT_PAYLOAD_JSON = '{}'
const INVALID_PAYLOAD_JSON_MESSAGE = '任务 payload 必须是合法 JSON 文本。'
const EXECUTION_STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  ...Object.values(TaskExecutionStatus).map((value) => ({
    value,
    label: value,
  })),
]

definePageMeta({
  title: TASKS_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.SystemRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.OpsOnly,
  requiredRuntimeFlag: RuntimeFeatureFlag.AdminOps,
})

const authStore = useAuthStore()
const client = createAdminOpsClient()
const runtime = ref<AdminTaskRuntimePayload | null>(null)
const executions = ref<AdminTaskExecutionRecordPayload[]>([])
const registrations = ref<AdminTaskRegistrationPayload[]>([])
const dispatchResult = ref<AdminTaskDispatchResultPayload | null>(null)
const status = ref('')
const jobKindFilter = ref('')
const jobKind = ref('')
const payloadJson = ref(DEFAULT_PAYLOAD_JSON)
const loading = ref(false)
const saving = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const canDispatch = computed(() => authStore.canScope(AuthScope.TaskDispatch))

const runtimeSummary = computed(() => {
  if (!runtime.value) {
    return '未读取'
  }

  return `${runtime.value.task_backend} / ${runtime.value.task_runtime_mode} / 传输:${runtime.value.transport_backend}`
})

const executionStatusTone = (executionStatus: TaskExecutionStatus) => {
  if (executionStatus === TaskExecutionStatus.Success) {
    return 'success'
  }

  if (
    executionStatus === TaskExecutionStatus.Failed ||
    executionStatus === TaskExecutionStatus.Retrying
  ) {
    return 'danger'
  }

  return 'neutral'
}

const formatPayloadJson = () => {
  try {
    const parsed = JSON.parse(payloadJson.value)
    payloadJson.value = JSON.stringify(parsed, null, 2)
  } catch {
    message.value = INVALID_PAYLOAD_JSON_MESSAGE
    messageVariant.value = 'warning'
  }
}

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '任务接口调用失败。'
  messageVariant.value = 'danger'
}

const loadRuntime = async () => {
  loading.value = true

  try {
    runtime.value = await client.tasks.runtime()
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const loadExecutions = async () => {
  loading.value = true

  try {
    const result = await client.tasks.executions({
      status: status.value as TaskExecutionStatus | '',
      job_kind: jobKindFilter.value,
    })
    executions.value = result.records
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const loadRegistrations = async () => {
  loading.value = true

  try {
    const result = await client.tasks.registrations()
    registrations.value = result.registrations
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const dispatchTask = async () => {
  try {
    JSON.parse(payloadJson.value)
  } catch {
    message.value = INVALID_PAYLOAD_JSON_MESSAGE
    messageVariant.value = 'warning'
    return
  }

  saving.value = true

  try {
    dispatchResult.value = await client.tasks.dispatch({
      job_kind: jobKind.value,
      payload_json: payloadJson.value,
    })
    message.value = dispatchResult.value.dispatched
      ? '任务已派发。'
      : '任务未派发,请检查派发结果。'
    messageVariant.value = dispatchResult.value.dispatched
      ? 'success'
      : 'warning'
    await loadExecutions()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void loadRuntime()
  void loadExecutions()
})
</script>
