<template>
  <PageContainer
    eyebrow="身份管理"
    title="Scope 管理"
    description="查看并维护后台接口与业务能力的最小权限单元（Scope），支持按关键字与启用状态筛选。"
  >
    <template #actions>
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="loading"
        @click="loadScopes"
      >
        <RefreshCw class="size-3.5" aria-hidden="true" />
        <span>刷新</span>
      </BaseButton>
    </template>

    <AppAlert
      v-if="message"
      :variant="messageVariant"
      title="操作结果"
      :description="message"
    />

    <AdminCard title="查询过滤">
      <form class="admin-toolbar" @submit.prevent="loadScopes">
        <BaseInput
          v-model="keyword"
          label="关键字"
          placeholder="搜索 scope code 或名称"
        />
        <BaseSelect
          v-model="enabledFilter"
          label="启用状态"
          :options="STATUS_FILTER_OPTIONS"
        />
        <BaseButton type="submit" :loading="loading">查询</BaseButton>
        <BaseButton
          v-if="keyword || enabledFilter"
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
      v-if="canManage"
      title="保存 scope"
      description="新增自定义 Scope，或在下方列表中点击「选择」加载既有项进行名称、描述与状态更新。"
    >
      <template #headerActions>
        <BaseButton
          v-if="scopeCode || scopeName || description"
          size="sm"
          variant="ghost"
          @click="clearEditor"
        >
          清空
        </BaseButton>
      </template>

      <AdminToolbar>
        <BaseInput
          v-model="scopeCode"
          label="scope code"
          placeholder="例如：report:read"
        />
        <BaseInput
          v-model="scopeName"
          label="scope 名称"
          placeholder="例如：报表读取"
        />
        <BaseInput
          v-model="description"
          label="描述"
          placeholder="简要说明授权用途（可选）"
        />
        <BaseSelect
          v-model="enabledValue"
          label="启用状态"
          :options="STATUS_VALUE_OPTIONS"
        />
        <BaseButton :loading="saving" @click="createScope">创建</BaseButton>
        <BaseButton variant="secondary" :loading="saving" @click="updateScope">
          更新
        </BaseButton>
      </AdminToolbar>
    </AdminCard>

    <AdminCard title="Scope 列表">
      <template #headerActions>
        <BaseBadge tone="neutral">共 {{ scopes.length }} 项</BaseBadge>
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>Code</th>
            <th>名称与描述</th>
            <th>状态</th>
            <th>类型</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="scope in scopes"
            :key="scope.scope_code"
            :class="scopeCode === scope.scope_code ? 'bg-accent-soft/55' : ''"
          >
            <td class="font-mono text-xs font-semibold break-words text-ink">
              {{ scope.scope_code }}
            </td>
            <td>
              <div class="grid gap-0.5">
                <span class="font-medium text-ink">{{ scope.scope_name }}</span>
                <span
                  v-if="scope.description"
                  class="text-xs leading-relaxed text-ink-muted"
                >
                  {{ scope.description }}
                </span>
              </div>
            </td>
            <td>
              <BaseBadge :tone="scope.enabled ? 'success' : 'danger'">
                {{ scope.enabled ? '启用' : '停用' }}
              </BaseBadge>
            </td>
            <td>
              <span
                class="inline-flex items-center rounded-md border border-line bg-surface-muted px-2 py-0.5 text-xs text-ink-muted"
              >
                {{ scope.scope_kind || '默认' }}
              </span>
            </td>
            <td>
              <div class="flex flex-wrap gap-1.5">
                <BaseButton
                  size="sm"
                  :variant="
                    scopeCode === scope.scope_code ? 'primary' : 'secondary'
                  "
                  @click="selectScope(scope)"
                >
                  选择
                </BaseButton>
                <BaseButton
                  v-if="canManage"
                  size="sm"
                  variant="danger"
                  @click="deleteScope(scope.scope_code)"
                >
                  删除
                </BaseButton>
              </div>
            </td>
          </tr>
          <tr v-if="!scopes.length">
            <td colspan="5" class="!py-10 !text-center text-sm text-ink-muted">
              {{ loading ? '正在读取 Scope 列表…' : '暂无 scope 记录' }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
    </AdminCard>
  </PageContainer>
</template>

<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import type { AdminScopePayload } from '~/types/admin-identity'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'

const SCOPES_PAGE_TITLE = 'Scope 管理'
const STATUS_ACTIVE_VALUE = 'true'
const STATUS_INACTIVE_VALUE = 'false'
const STATUS_FILTER_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: STATUS_ACTIVE_VALUE, label: '启用' },
  { value: STATUS_INACTIVE_VALUE, label: '停用' },
]
const STATUS_VALUE_OPTIONS = [
  { value: STATUS_ACTIVE_VALUE, label: '启用' },
  { value: STATUS_INACTIVE_VALUE, label: '停用' },
]

definePageMeta({
  title: SCOPES_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.AuthRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.BusinessAdmin,
})

const authStore = useAuthStore()
const client = createAdminIdentityClient()
const scopes = ref<AdminScopePayload[]>([])
const keyword = ref('')
const enabledFilter = ref('')
const scopeCode = ref('')
const scopeName = ref('')
const description = ref('')
const enabledValue = ref(STATUS_ACTIVE_VALUE)
const loading = ref(false)
const saving = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const canManage = computed(() => authStore.canScope(AuthScope.AuthManage))

const enabledQuery = computed(() => {
  if (enabledFilter.value === STATUS_ACTIVE_VALUE) {
    return true
  }

  if (enabledFilter.value === STATUS_INACTIVE_VALUE) {
    return false
  }

  return undefined
})

const enabledBody = computed(() => enabledValue.value === STATUS_ACTIVE_VALUE)

const clearEditor = () => {
  scopeCode.value = ''
  scopeName.value = ''
  description.value = ''
  enabledValue.value = STATUS_ACTIVE_VALUE
}

const showSuccess = (nextMessage: string) => {
  message.value = nextMessage
  messageVariant.value = 'success'
}

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || 'Scope 接口调用失败。'
  messageVariant.value = 'danger'
}

const loadScopes = async () => {
  loading.value = true

  try {
    const result = await client.scopes.list({
      keyword: keyword.value,
      enabled: enabledQuery.value,
    })
    scopes.value = result.scopes
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const resetFilters = async () => {
  keyword.value = ''
  enabledFilter.value = ''
  await loadScopes()
}

const createScope = async () => {
  saving.value = true

  try {
    await client.scopes.create({
      scope_code: scopeCode.value,
      scope_name: scopeName.value,
      description: description.value || null,
      enabled: enabledBody.value,
    })
    showSuccess('Scope 已创建。')
    await loadScopes()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const updateScope = async () => {
  saving.value = true

  try {
    await client.scopes.update(scopeCode.value, {
      scope_name: scopeName.value,
      description: description.value || null,
      enabled: enabledBody.value,
    })
    showSuccess('Scope 已更新。')
    await loadScopes()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const deleteScope = async (nextScopeCode: string) => {
  saving.value = true

  try {
    await client.scopes.delete(nextScopeCode)
    showSuccess('Scope 已删除。')
    await loadScopes()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const selectScope = (scope: AdminScopePayload) => {
  scopeCode.value = scope.scope_code
  scopeName.value = scope.scope_name
  description.value = scope.description || ''
  enabledValue.value = scope.enabled
    ? STATUS_ACTIVE_VALUE
    : STATUS_INACTIVE_VALUE
}

onMounted(() => {
  void loadScopes()
})
</script>
