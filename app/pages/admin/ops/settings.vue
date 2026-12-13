<template>
  <PageContainer
    eyebrow="运维控制面"
    title="配置热更新"
    description="读取服务端待生效候选配置摘要（Version 与 Digest），并在具备系统管理权限时执行原子热更新。"
  >
    <AppAlert
      v-if="message && messageVariant !== 'info'"
      :variant="messageVariant"
      title="配置热更新"
      :description="message"
    />

    <section
      class="grid grid-cols-1 gap-4 lg:grid-cols-12"
      aria-label="配置热更新"
    >
      <AdminCard
        tag="article"
        :span="6"
        title="候选配置快照"
        description="核对当前待应用的候选配置版本标识与完整性摘要。"
      >
        <template #headerActions>
          <BaseBadge :tone="candidate ? 'primary' : 'neutral'">
            {{ candidate ? '已就绪' : '待读取' }}
          </BaseBadge>
        </template>

        <dl
          class="m-0 grid gap-3 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs"
        >
          <div class="flex items-center justify-between gap-3">
            <dt class="text-ink-muted">候选版本</dt>
            <dd class="m-0 font-mono font-semibold text-ink">
              {{ candidate?.candidate_version || '未读取' }}
            </dd>
          </div>
          <div class="grid gap-1 border-t border-line pt-2.5">
            <dt class="text-ink-muted">配置摘要（Digest）</dt>
            <dd
              class="m-0 rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-xs break-all text-ink"
            >
              {{ candidate?.digest || '无' }}
            </dd>
          </div>
        </dl>

        <div>
          <BaseButton
            variant="secondary"
            :loading="loading"
            @click="readCandidate"
          >
            读取候选
          </BaseButton>
        </div>
      </AdminCard>

      <AdminCard
        tag="article"
        :span="6"
        title="热更新执行"
        description="在运行期原子切换至候选配置；若校验失败将自动触发回滚保护。"
      >
        <template #headerActions>
          <BaseBadge
            v-if="result"
            :tone="result.success ? 'success' : 'warning'"
          >
            {{ result.success ? '执行成功' : '未生效' }}
          </BaseBadge>
        </template>

        <div
          class="grid gap-2 rounded-xl border border-line bg-surface-muted/40 p-4 text-xs"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="text-ink-muted">最近执行状态</span>
            <strong class="font-semibold text-ink">
              {{
                result
                  ? `成功：${result.success ? '是' : '否'} / 回滚：${result.rolled_back ? '是' : '否'}`
                  : '本次会话尚未执行'
              }}
            </strong>
          </div>
          <p v-if="result?.reason" class="m-0 text-xs text-ink-muted">
            原因：{{ result.reason }}
          </p>
        </div>

        <p
          v-if="!canApplyReload"
          class="m-0 rounded-xl border border-line bg-surface-muted/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted"
        >
          当前账号缺少系统管理权限（system:manage），仅可检视候选配置，无法执行配置热更新。
        </p>
        <div v-if="canApplyReload">
          <BaseButton variant="danger" :loading="saving" @click="applyReload">
            执行热更新
          </BaseButton>
        </div>
      </AdminCard>
    </section>
  </PageContainer>
</template>

<script setup lang="ts">
import type {
  AdminSettingsReloadCandidatePayload,
  AdminSettingsReloadResultPayload,
} from '~/types/admin-ops'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'
import { RuntimeFeatureFlag } from '~/types/app'

const SETTINGS_PAGE_TITLE = '配置热更新'

definePageMeta({
  title: SETTINGS_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.SystemRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.OpsOnly,
  requiredRuntimeFlag: RuntimeFeatureFlag.AdminOps,
})

const client = createAdminOpsClient()
const authStore = useAuthStore()
const candidate = ref<AdminSettingsReloadCandidatePayload | null>(null)
const result = ref<AdminSettingsReloadResultPayload | null>(null)
const loading = ref(false)
const saving = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const canApplyReload = computed(() =>
  authStore.canScope(AuthScope.SystemManage),
)

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '配置热更新接口调用失败。'
  messageVariant.value = 'danger'
}

const readCandidate = async () => {
  loading.value = true

  try {
    candidate.value = await client.settingsReload.candidate()
    message.value = '候选配置已读取。'
    messageVariant.value = 'info'
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const applyReload = async () => {
  if (!canApplyReload.value) {
    message.value = '当前账号缺少系统管理权限，无法执行配置热更新。'
    messageVariant.value = 'warning'
    return
  }

  saving.value = true

  try {
    result.value = await client.settingsReload.execute()
    message.value = result.value.success ? '热更新已执行。' : '热更新未成功。'
    messageVariant.value = result.value.success ? 'success' : 'warning'
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void readCandidate()
})
</script>
