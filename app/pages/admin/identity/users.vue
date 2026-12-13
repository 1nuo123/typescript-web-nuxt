<template>
  <PageContainer
    eyebrow="身份管理"
    title="管理员用户"
    description="管理后台账号生命周期、角色绑定、直接 Scope 授权以及启停与密码重置。"
  >
    <template #actions>
      <BaseButton
        variant="secondary"
        size="sm"
        :loading="loading"
        @click="loadUsers"
      >
        <RefreshCw class="size-3.5" aria-hidden="true" />
        <span>刷新列表</span>
      </BaseButton>
    </template>

    <AppAlert
      v-if="message"
      :variant="messageVariant"
      title="操作结果"
      :description="message"
    />

    <div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <AdminCard
        :span="canManage ? 6 : 12"
        title="查询过滤"
        description="按用户名关键字与启用状态检索用户记录。"
      >
        <form class="admin-toolbar" @submit.prevent="searchUsers">
          <BaseInput
            v-model="keyword"
            label="关键字"
            placeholder="搜索用户名或主体"
          />
          <BaseSelect
            v-model="activeFilter"
            label="启用状态"
            :options="STATUS_FILTER_OPTIONS"
          />
          <BaseButton type="submit" :loading="loading">查询</BaseButton>
          <BaseButton
            v-if="keyword || activeFilter"
            type="button"
            variant="ghost"
            :disabled="loading"
            @click="resetSearch"
          >
            重置
          </BaseButton>
        </form>
      </AdminCard>

      <AdminCard
        v-if="canManage"
        :span="6"
        title="创建用户"
        description="新建管理员或受控账号，并可同时绑定初始角色。"
      >
        <form class="admin-toolbar" @submit.prevent="createUser">
          <BaseInput
            v-model="createUsername"
            label="用户名"
            placeholder="小写字母/数字组合"
          />
          <BaseInput
            v-model="createPassword"
            label="密码"
            type="password"
            placeholder="至少 12 位密码"
          />
          <BaseInput
            v-model="createRoleKeys"
            label="角色 keys"
            placeholder="例如：admin"
            hint="逗号分隔"
          />
          <BaseButton type="submit" :loading="saving">创建</BaseButton>
        </form>
      </AdminCard>
    </div>

    <AdminCard title="用户列表">
      <template #headerActions>
        <div class="flex flex-wrap items-center gap-2">
          <BaseBadge tone="neutral">共 {{ total }} 位用户</BaseBadge>
          <span v-if="canManage" class="text-xs text-ink-muted">
            点击「选择」在下方展开用户维护工作区
          </span>
        </div>
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>用户名</th>
            <th>主体</th>
            <th>状态</th>
            <th>角色</th>
            <th>直接 scopes</th>
            <th>最终 scopes</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="user in users"
            :key="user.subject_id"
            :class="
              selectedUser?.subject_id === user.subject_id
                ? 'bg-accent-soft/55'
                : ''
            "
          >
            <td class="font-semibold text-ink">{{ user.username }}</td>
            <td class="font-mono text-xs break-words text-ink-muted">
              {{ user.subject_id }}
            </td>
            <td>
              <BaseBadge :tone="user.is_active ? 'success' : 'danger'">
                {{ user.is_active ? '启用' : '停用' }}
              </BaseBadge>
            </td>
            <td>
              <div v-if="user.role_keys.length" class="flex flex-wrap gap-1">
                <template v-for="(role, idx) in user.role_keys" :key="role">
                  <span
                    class="inline-flex items-center rounded-md border border-line bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink"
                  >
                    {{ role }}
                  </span>
                  <span v-if="idx < user.role_keys.length - 1" class="sr-only"
                    >,
                  </span>
                </template>
              </div>
              <span v-else class="text-xs text-ink-muted">无</span>
            </td>
            <td>
              <div
                v-if="user.direct_scope_codes.length"
                class="flex flex-wrap gap-1"
              >
                <template
                  v-for="(code, idx) in user.direct_scope_codes"
                  :key="code"
                >
                  <span
                    class="inline-flex items-center rounded-md border border-accent/20 bg-accent-soft/75 px-2 py-0.5 font-mono text-xs text-accent"
                  >
                    {{ code }}
                  </span>
                  <span
                    v-if="idx < user.direct_scope_codes.length - 1"
                    class="sr-only"
                    >,
                  </span>
                </template>
              </div>
              <span v-else class="text-xs text-ink-muted">无</span>
            </td>
            <td>
              <div
                v-if="user.effective_scope_codes.length"
                class="flex flex-wrap gap-1"
              >
                <template
                  v-for="(code, idx) in user.effective_scope_codes"
                  :key="code"
                >
                  <span
                    class="inline-flex items-center rounded-md border border-line bg-surface-muted/75 px-2 py-0.5 font-mono text-xs text-ink"
                  >
                    {{ code }}
                  </span>
                  <span
                    v-if="idx < user.effective_scope_codes.length - 1"
                    class="sr-only"
                    >,
                  </span>
                </template>
              </div>
              <span v-else class="text-xs text-ink-muted">无</span>
            </td>
            <td>
              <div class="flex flex-wrap gap-1.5">
                <BaseButton
                  size="sm"
                  :variant="
                    selectedUser?.subject_id === user.subject_id
                      ? 'primary'
                      : 'secondary'
                  "
                  @click="selectUser(user)"
                >
                  选择
                </BaseButton>
                <BaseButton
                  v-if="canManage && user.is_active"
                  size="sm"
                  variant="danger"
                  @click="disableUser(user.subject_id)"
                >
                  停用
                </BaseButton>
                <BaseButton
                  v-if="canManage && !user.is_active"
                  size="sm"
                  variant="secondary"
                  @click="enableUser(user.subject_id)"
                >
                  启用
                </BaseButton>
              </div>
            </td>
          </tr>
          <tr v-if="!users.length">
            <td colspan="7" class="!py-10 !text-center text-sm text-ink-muted">
              {{ loading ? '正在读取用户列表…' : '暂无用户记录' }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
      <AdminPagination
        :total="total"
        :page-size="ADMIN_IDENTITY_DEFAULT_PAGE_SIZE"
        :offset="offset"
        :disabled="loading"
        @change="changePage"
      />
    </AdminCard>

    <div
      v-if="selectedUser && canManage"
      ref="maintenanceSection"
      class="scroll-mt-20"
    >
      <AdminCard
        :title="`维护用户：${selectedUser.username}`"
        description="按分区执行基础资料修改、密码重置及高危角色与直接 Scope 授权替换。"
      >
        <template #headerActions>
          <code
            class="rounded-md border border-line bg-surface-muted px-2 py-1 font-mono text-xs text-ink-muted"
          >
            {{ selectedUser.subject_id }}
          </code>
          <BaseBadge :tone="selectedUser.is_active ? 'success' : 'danger'">
            {{ selectedUser.is_active ? '启用中' : '已停用' }}
          </BaseBadge>
          <BaseButton size="sm" variant="ghost" @click="selectedUser = null">
            收起
          </BaseButton>
        </template>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div
            class="grid content-start gap-3 rounded-xl border border-line bg-surface-muted/35 p-4"
          >
            <h3
              class="m-0 text-xs font-semibold tracking-wide uppercase text-ink-muted"
            >
              用户名变更
            </h3>
            <BaseInput v-model="editUsername" label="新用户名" />
            <div>
              <BaseButton size="sm" :loading="saving" @click="updateUser">
                更新用户名
              </BaseButton>
            </div>
          </div>

          <div
            class="grid content-start gap-3 rounded-xl border border-line bg-surface-muted/35 p-4"
          >
            <h3
              class="m-0 text-xs font-semibold tracking-wide uppercase text-ink-muted"
            >
              凭据重置
            </h3>
            <BaseInput
              v-model="resetPasswordValue"
              label="新密码"
              type="password"
              placeholder="输入至少 12 位新密码"
            />
            <div>
              <BaseButton
                size="sm"
                variant="secondary"
                :loading="saving"
                @click="resetPassword"
              >
                重置密码
              </BaseButton>
            </div>
          </div>

          <div
            class="grid content-start gap-3 rounded-xl border border-line bg-surface-muted/35 p-4"
          >
            <h3
              class="m-0 text-xs font-semibold tracking-wide uppercase text-ink-muted"
            >
              状态变更审计原因
            </h3>
            <BaseInput
              v-model="statusReason"
              label="启停原因"
              hint="停用或启用用户时随审计记录上报（1~256 字符）"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div
            class="grid content-start gap-3.5 rounded-xl border border-warning/25 bg-warning-soft/20 p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="m-0 text-sm font-semibold text-ink">角色授权替换</h3>
              <button
                type="button"
                class="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[0.7rem] text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
                title="点击自动填入确认短语"
                @click="
                  roleReplaceConfirmation =
                    ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE
                "
              >
                填入 {{ ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE }}
              </button>
            </div>
            <BaseInput
              v-model="editRoleKeys"
              label="角色 keys"
              hint="逗号分隔"
            />
            <BaseInput
              v-model="roleReplaceConfirmation"
              label="高危确认短语"
              :hint="`角色替换属高危授权变更,须输入 ${ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE}`"
            />
            <div>
              <BaseButton size="sm" :loading="saving" @click="replaceRoles">
                替换角色
              </BaseButton>
            </div>
          </div>

          <div
            class="grid content-start gap-3.5 rounded-xl border border-warning/25 bg-warning-soft/20 p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="m-0 text-sm font-semibold text-ink">
                直接 Scopes 授权替换
              </h3>
              <button
                type="button"
                class="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[0.7rem] text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
                title="点击自动填入确认短语"
                @click="
                  scopeReplaceConfirmation =
                    ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE
                "
              >
                填入 {{ ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE }}
              </button>
            </div>
            <BaseInput
              v-model="editScopeCodes"
              label="直接 scopes"
              hint="逗号分隔；最终 scopes 同时包含角色授权"
            />
            <BaseInput
              v-model="scopeReplaceConfirmation"
              label="高危确认短语"
              :hint="`直接 scope 替换属高危授权变更,须输入 ${ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE}`"
            />
            <div>
              <BaseButton size="sm" :loading="saving" @click="replaceScopes">
                替换直接 scopes
              </BaseButton>
            </div>
          </div>
        </div>
      </AdminCard>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import type { AdminUserPayload } from '~/types/admin-identity'
import {
  ADMIN_IDENTITY_DEFAULT_PAGE_SIZE,
  ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE,
} from '~/types/admin-identity'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'

const USERS_PAGE_TITLE = '管理员用户'
const STATUS_ACTIVE_VALUE = 'true'
const STATUS_INACTIVE_VALUE = 'false'
const DEFAULT_STATUS_REASON = 'frontend.admin.identity.user_status_change'
const STATUS_FILTER_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: STATUS_ACTIVE_VALUE, label: '启用' },
  { value: STATUS_INACTIVE_VALUE, label: '停用' },
]

definePageMeta({
  title: USERS_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.AuthRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.BusinessAdmin,
})

const authStore = useAuthStore()
const client = createAdminIdentityClient()
const users = ref<AdminUserPayload[]>([])
const selectedUser = ref<AdminUserPayload | null>(null)
const maintenanceSection = ref<HTMLElement | null>(null)
const keyword = ref('')
const activeFilter = ref('')
const createUsername = ref('')
const createPassword = ref('')
const createRoleKeys = ref('')
const editUsername = ref('')
const editRoleKeys = ref('')
const editScopeCodes = ref('')
const roleReplaceConfirmation = ref('')
const scopeReplaceConfirmation = ref('')
const resetPasswordValue = ref('')
const statusReason = ref(DEFAULT_STATUS_REASON)
const total = ref(0)
const offset = ref(0)
const loading = ref(false)
const saving = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const canManage = computed(() => authStore.canScope(AuthScope.AuthManage))

const activeQuery = computed(() => {
  if (activeFilter.value === STATUS_ACTIVE_VALUE) {
    return true
  }

  if (activeFilter.value === STATUS_INACTIVE_VALUE) {
    return false
  }

  return undefined
})

const roleKeysFromText = (value: string) => {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

const scopeCodesFromText = (value: string) => {
  return [...new Set(roleKeysFromText(value))]
}

const showSuccess = (nextMessage: string) => {
  message.value = nextMessage
  messageVariant.value = 'success'
}

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '用户接口调用失败。'
  messageVariant.value = 'danger'
}

const loadUsers = async () => {
  loading.value = true

  try {
    const page = await client.users.list({
      keyword: keyword.value,
      is_active: activeQuery.value,
      offset: offset.value,
    })
    users.value = page.users
    total.value = page.total
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const searchUsers = async () => {
  offset.value = 0
  await loadUsers()
}

const resetSearch = async () => {
  keyword.value = ''
  activeFilter.value = ''
  offset.value = 0
  await loadUsers()
}

const changePage = async (nextOffset: number) => {
  offset.value = nextOffset
  await loadUsers()
}

const createUser = async () => {
  saving.value = true

  try {
    await client.users.create({
      username: createUsername.value,
      password: createPassword.value,
      role_keys: roleKeysFromText(createRoleKeys.value),
      subject_id: null,
    })
    createUsername.value = ''
    createPassword.value = ''
    createRoleKeys.value = ''
    showSuccess('用户已创建。')
    await loadUsers()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const selectUser = (user: AdminUserPayload) => {
  selectedUser.value = user
  editUsername.value = user.username
  editRoleKeys.value = user.role_keys.join(', ')
  editScopeCodes.value = user.direct_scope_codes.join(', ')
  roleReplaceConfirmation.value = ''
  scopeReplaceConfirmation.value = ''
  resetPasswordValue.value = ''
  void nextTick(() => {
    maintenanceSection.value?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
    })
  })
}

const updateUser = async () => {
  if (!selectedUser.value) {
    return
  }

  saving.value = true

  try {
    await client.users.update(selectedUser.value.subject_id, {
      username: editUsername.value || null,
    })
    showSuccess('用户已更新。')
    await loadUsers()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const replaceRoles = async () => {
  if (!selectedUser.value) {
    return
  }

  saving.value = true

  try {
    await client.users.replaceRoles(selectedUser.value.subject_id, {
      role_keys: roleKeysFromText(editRoleKeys.value),
      confirmation: roleReplaceConfirmation.value,
    })
    roleReplaceConfirmation.value = ''
    showSuccess('用户角色已替换。')
    await loadUsers()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const replaceScopes = async () => {
  if (!selectedUser.value) {
    return
  }

  saving.value = true

  try {
    const updated = await client.users.replaceScopes(
      selectedUser.value.subject_id,
      {
        scope_codes: scopeCodesFromText(editScopeCodes.value),
        confirmation: scopeReplaceConfirmation.value,
      },
    )
    selectedUser.value = updated
    editScopeCodes.value = updated.direct_scope_codes.join(', ')
    scopeReplaceConfirmation.value = ''
    showSuccess('用户直接 scopes 已替换。')
    await loadUsers()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const resetPassword = async () => {
  if (!selectedUser.value) {
    return
  }

  saving.value = true

  try {
    await client.users.resetPassword(selectedUser.value.subject_id, {
      password: resetPasswordValue.value,
    })
    resetPasswordValue.value = ''
    showSuccess('密码已重置。')
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const disableUser = async (subjectId: string) => {
  saving.value = true

  try {
    await client.users.disable(subjectId, {
      reason: statusReason.value || DEFAULT_STATUS_REASON,
    })
    showSuccess('用户已停用。')
    await loadUsers()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const enableUser = async (subjectId: string) => {
  saving.value = true

  try {
    await client.users.enable(subjectId, {
      reason: statusReason.value || DEFAULT_STATUS_REASON,
    })
    showSuccess('用户已启用。')
    await loadUsers()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void loadUsers()
})
</script>
