<template>
  <PageContainer
    eyebrow="运维控制面"
    title="安全防护"
    description="检视异常访问 IP 摘要封禁记录，并按安全管理权限执行手动封禁或提前释放。"
  >
    <template #actions>
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="loading"
        @click="loadBlocks"
      >
        <RefreshCw class="size-3.5" aria-hidden="true" />
        <span>刷新记录</span>
      </BaseButton>
    </template>

    <AppAlert
      v-if="message"
      :variant="messageVariant"
      title="安全防护"
      :description="message"
    />

    <div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <AdminCard
        :span="canManageSecurity ? 5 : 12"
        title="查询封禁"
        description="按封禁状态或 IP 脱敏摘要筛选记录。"
      >
        <form class="admin-toolbar" @submit.prevent="loadBlocks">
          <BaseInput
            v-model="status"
            label="状态"
            placeholder="例如：active / released"
          />
          <BaseInput
            v-model="ipDigestFilter"
            label="IP 摘要"
            placeholder="输入 IP 摘要"
          />
          <BaseButton type="submit" :loading="loading">查询</BaseButton>
          <BaseButton
            v-if="status || ipDigestFilter"
            type="button"
            variant="ghost"
            :disabled="loading"
            @click="resetFilters"
          >
            重置
          </BaseButton>
        </form>
      </AdminCard>

      <AdminCard
        v-if="canManageSecurity"
        :span="7"
        title="手动封禁与释放"
        description="针对指定 IP 摘要下发临时封禁时长，或记录审计原因后立即解封。"
      >
        <template #headerActions>
          <div class="flex flex-wrap items-center gap-1">
            <button
              v-for="preset in DURATION_PRESETS"
              :key="preset.seconds"
              type="button"
              class="rounded-md border px-2 py-0.5 text-[0.7rem] font-medium transition-colors"
              :class="
                blockSeconds === preset.seconds
                  ? 'border-primary bg-primary text-canvas'
                  : 'border-line bg-surface-muted text-ink-muted hover:text-ink'
              "
              @click="blockSeconds = preset.seconds"
            >
              {{ preset.label }}
            </button>
          </div>
        </template>

        <AdminToolbar>
          <BaseInput
            v-model="ipDigest"
            label="IP 摘要"
            placeholder="输入或从下方表格选择 IP 摘要"
          />
          <label class="base-field grid min-w-0 gap-1.5">
            <span class="text-[0.8125rem] font-medium text-ink">封禁秒数</span>
            <input
              v-model.number="blockSeconds"
              class="min-h-10 w-full min-w-0 px-3 text-[0.875rem] tabular-nums transition-[border-color,box-shadow] outline-none hover:border-line-strong focus:border-primary focus:ring-[3px] focus:ring-primary/12"
              type="number"
              min="1"
            />
          </label>
          <BaseInput v-model="releaseReason" label="释放原因" />
          <BaseButton variant="danger" :loading="saving" @click="createBlock">
            封禁
          </BaseButton>
          <BaseButton
            variant="secondary"
            :loading="saving"
            @click="releaseBlock"
          >
            释放
          </BaseButton>
        </AdminToolbar>
      </AdminCard>
    </div>

    <AdminCard title="封禁记录">
      <template #headerActions>
        <BaseBadge tone="neutral">{{ records.length }} 条记录</BaseBadge>
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>记录 ID</th>
            <th>IP 摘要</th>
            <th>状态</th>
            <th>原因</th>
            <th>截止时间</th>
            <th v-if="canManageSecurity">快捷操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="record in records"
            :key="record.record_id"
            :class="ipDigest === record.ip_digest ? 'bg-accent-soft/55' : ''"
          >
            <td class="font-mono text-xs break-words text-ink-muted">
              {{ record.record_id }}
            </td>
            <td class="font-mono text-xs font-semibold break-words text-ink">
              {{ record.ip_digest }}
            </td>
            <td>
              <BaseBadge
                :tone="record.status === 'active' ? 'danger' : 'neutral'"
              >
                {{ record.status }}
              </BaseBadge>
            </td>
            <td class="text-xs">{{ record.reason }}</td>
            <td class="text-xs tabular-nums">
              <span class="block font-medium text-ink">
                {{ formatEpoch(record.blocked_until_epoch) }}
              </span>
              <span class="font-mono text-[0.6875rem] text-ink-muted">
                epoch: {{ record.blocked_until_epoch }}
              </span>
            </td>
            <td v-if="canManageSecurity">
              <BaseButton
                size="sm"
                variant="secondary"
                @click="ipDigest = record.ip_digest"
              >
                填入摘要
              </BaseButton>
            </td>
          </tr>
          <tr v-if="!records.length">
            <td
              :colspan="canManageSecurity ? 6 : 5"
              class="!py-10 !text-center text-sm text-ink-muted"
            >
              {{ loading ? '正在读取封禁记录…' : '暂无封禁记录' }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
    </AdminCard>
  </PageContainer>
</template>

<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import type { SecurityIpBlockRecordPayload } from '~/types/security-protection'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'
import { RuntimeFeatureFlag } from '~/types/app'

const SECURITY_PAGE_TITLE = '安全防护'
const DEFAULT_BLOCK_SECONDS = 3600
const DEFAULT_RELEASE_REASON = 'frontend.admin.security.release'
const DURATION_PRESETS = [
  { label: '15 分钟', seconds: 900 },
  { label: '1 小时', seconds: 3600 },
  { label: '24 小时', seconds: 86400 },
  { label: '7 天', seconds: 604800 },
]

definePageMeta({
  title: SECURITY_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.SystemRead, AuthScope.SecurityManage],
  adminBoundaryPolicy: AdminBoundaryPolicy.OpsOnly,
  requiredRuntimeFlag: RuntimeFeatureFlag.AdminOps,
})

const authStore = useAuthStore()
const client = createAdminOpsClient()
const records = ref<SecurityIpBlockRecordPayload[]>([])
const status = ref('')
const ipDigestFilter = ref('')
const ipDigest = ref('')
const blockSeconds = ref(DEFAULT_BLOCK_SECONDS)
const releaseReason = ref(DEFAULT_RELEASE_REASON)
const loading = ref(false)
const saving = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const canManageSecurity = computed(() =>
  authStore.canScope(AuthScope.SecurityManage),
)

const formatEpoch = (epochSeconds: number) => {
  if (!Number.isFinite(epochSeconds) || epochSeconds <= 0) {
    return String(epochSeconds)
  }
  return new Date(epochSeconds * 1000).toLocaleString('zh-CN', {
    hour12: false,
  })
}

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '安全防护接口调用失败。'
  messageVariant.value = 'danger'
}

const loadBlocks = async () => {
  loading.value = true

  try {
    const result = await client.security.list({
      status: status.value,
      ip_digest: ipDigestFilter.value,
    })
    records.value = result.records
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const resetFilters = async () => {
  status.value = ''
  ipDigestFilter.value = ''
  await loadBlocks()
}

const createBlock = async () => {
  saving.value = true

  try {
    await client.security.create({
      ip_digest: ipDigest.value,
      block_seconds: blockSeconds.value,
    })
    message.value = 'IP 封禁已创建。'
    messageVariant.value = 'success'
    await loadBlocks()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const releaseBlock = async () => {
  saving.value = true

  try {
    await client.security.release({
      ip_digest: ipDigest.value,
      released_reason: releaseReason.value,
    })
    message.value = 'IP 封禁已释放。'
    messageVariant.value = 'success'
    await loadBlocks()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void loadBlocks()
})
</script>
