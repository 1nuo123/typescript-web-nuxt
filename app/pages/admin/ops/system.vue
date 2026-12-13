<template>
  <PageContainer
    eyebrow="运维控制面"
    title="系统概览"
    description="实时观测服务端应用版本、环境配置、依赖资源状态及存活与就绪探针。"
  >
    <template #actions>
      <BaseButton size="sm" :loading="loading" @click="loadSystem">
        <RefreshCw class="size-3.5" aria-hidden="true" />
        <span>刷新系统信息</span>
      </BaseButton>
      <BaseButton
        size="sm"
        variant="secondary"
        :loading="loading"
        @click="loadHealth"
      >
        <Activity class="size-3.5" aria-hidden="true" />
        <span>刷新健康探针</span>
      </BaseButton>
    </template>

    <AppAlert
      v-if="message && messageVariant !== 'info'"
      :variant="messageVariant"
      title="系统概览"
      :description="message"
    />

    <section
      class="grid grid-cols-1 gap-4 lg:grid-cols-12"
      aria-label="系统状态"
    >
      <AdminCard
        tag="article"
        :span="4"
        title="系统实例"
        description="当前运行应用元数据与启用模块。"
      >
        <dl class="m-0 grid gap-2.5 text-sm">
          <div class="flex items-center justify-between gap-3">
            <dt class="text-xs text-ink-muted">应用名称</dt>
            <dd class="m-0 font-semibold text-ink">
              {{ info?.application_name || '未读取' }}
            </dd>
          </div>
          <div class="flex items-center justify-between gap-3">
            <dt class="text-xs text-ink-muted">版本 / 环境</dt>
            <dd class="m-0 font-mono text-xs text-ink">
              {{ info?.version || '未知' }} · {{ info?.environment || '未知' }}
            </dd>
          </div>
          <div class="grid gap-1.5 border-t border-line pt-2.5">
            <dt class="text-xs text-ink-muted">已启用模块</dt>
            <dd class="m-0">
              <div
                v-if="info?.enabled_modules.length"
                class="flex flex-wrap gap-1"
              >
                <span
                  v-for="mod in info.enabled_modules"
                  :key="mod"
                  class="inline-flex items-center rounded-md border border-line bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink"
                >
                  {{ mod }}
                </span>
              </div>
              <span v-else class="text-xs text-ink-muted">未知</span>
            </dd>
          </div>
        </dl>
      </AdminCard>

      <AdminCard
        tag="article"
        :span="4"
        title="Live 存活探针"
        description="进程主循环与基础 HTTP 响应存活状态。"
      >
        <div
          class="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-muted/45 px-4 py-3.5"
        >
          <div class="flex items-center gap-2.5">
            <span
              class="size-2.5 rounded-full"
              :class="live?.ready ? 'bg-success' : 'bg-warning'"
              aria-hidden="true"
            />
            <span class="text-sm font-medium text-ink">
              {{
                live ? (live.ready ? '进程正常存活' : '存活未就绪') : '等待探测'
              }}
            </span>
          </div>
          <BaseBadge :tone="live?.ready ? 'success' : 'warning'">
            {{
              live
                ? `${live.status} / ${live.ready ? '正常' : '未就绪'}`
                : '未确认'
            }}
          </BaseBadge>
        </div>
      </AdminCard>

      <AdminCard
        tag="article"
        :span="4"
        title="Ready 就绪探针"
        description="上游依赖与服务流量承接就绪检查。"
      >
        <div
          class="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface-muted/45 px-4 py-3.5"
        >
          <div class="flex items-center gap-2.5">
            <span
              class="size-2.5 rounded-full"
              :class="ready?.ready ? 'bg-success' : 'bg-warning'"
              aria-hidden="true"
            />
            <span class="text-sm font-medium text-ink">
              {{
                ready
                  ? ready.ready
                    ? '服务可承接流量'
                    : '依赖未就绪'
                  : '等待探测'
              }}
            </span>
          </div>
          <BaseBadge :tone="ready?.ready ? 'success' : 'warning'">
            {{
              ready
                ? `${ready.status} / ${ready.ready ? '就绪' : '未就绪'}`
                : '未确认'
            }}
          </BaseBadge>
        </div>
      </AdminCard>
    </section>

    <AdminCard
      title="依赖资源状态"
      description="数据库、缓存、实时通道等底层资源健康快照。"
    >
      <template #headerActions>
        <BaseBadge tone="neutral">
          {{ info?.resources.length ?? 0 }} 项资源
        </BaseBadge>
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>资源名称</th>
            <th>健康状态</th>
            <th>诊断详情</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="resource in info?.resources ?? []"
            :key="resource.resource_name"
          >
            <td class="font-mono text-xs font-semibold text-ink">
              {{ resource.resource_name }}
            </td>
            <td>
              <BaseBadge
                :tone="
                  resource.status === RuntimeResourceStatus.Ready
                    ? 'success'
                    : resource.status === RuntimeResourceStatus.Failed
                      ? 'danger'
                      : 'neutral'
                "
              >
                {{ resource.status }}
              </BaseBadge>
            </td>
            <td class="text-xs text-ink-muted">
              {{ resource.detail || '无' }}
            </td>
          </tr>
          <tr v-if="!info?.resources.length">
            <td colspan="3" class="!py-10 !text-center text-sm text-ink-muted">
              {{ loading ? '正在检测底层资源…' : '暂无资源状态' }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
    </AdminCard>
  </PageContainer>
</template>

<script setup lang="ts">
import { Activity, RefreshCw } from '@lucide/vue'
import type {
  HealthProbePayload,
  SystemOverviewAdminPayload,
} from '~/types/admin-ops'
import { RuntimeResourceStatus } from '~/types/admin-ops'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'
import { RuntimeFeatureFlag } from '~/types/app'

const SYSTEM_PAGE_TITLE = '系统概览'

definePageMeta({
  title: SYSTEM_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.SystemRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.OpsOnly,
  requiredRuntimeFlag: RuntimeFeatureFlag.AdminOps,
})

const client = createAdminOpsClient()
const info = ref<SystemOverviewAdminPayload | null>(null)
const live = ref<HealthProbePayload | null>(null)
const ready = ref<HealthProbePayload | null>(null)
const loading = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '系统接口调用失败。'
  messageVariant.value = 'danger'
}

const loadSystem = async () => {
  loading.value = true

  try {
    info.value = await client.systemOverview.info()
    message.value = '系统信息已刷新。'
    messageVariant.value = 'info'
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const loadHealth = async () => {
  loading.value = true

  try {
    live.value = await client.systemOverview.live()
    ready.value = await client.systemOverview.ready()
    message.value = '健康探针已刷新。'
    messageVariant.value = 'info'
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadSystem()
  void loadHealth()
})
</script>
