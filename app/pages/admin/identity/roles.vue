<template>
  <PageContainer
    eyebrow="身份管理"
    title="角色管理"
    description="维护后台管理角色定义、角色名称及绑定的权限 Scope 集合。"
  >
    <AppAlert
      v-if="message"
      :variant="messageVariant"
      title="操作结果"
      :description="message"
    />

    <AdminCard title="角色检索">
      <form class="admin-toolbar" @submit.prevent="searchRoles">
        <BaseInput
          v-model="keyword"
          label="关键字"
          placeholder="搜索角色 key 或角色名称"
        />
        <BaseButton type="submit" :loading="loading">查询角色</BaseButton>
        <BaseButton
          v-if="keyword"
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
      title="保存角色"
      description="创建新角色，或从下方列表点击「选择」后更新现有角色名称与授权 Scope。"
    >
      <template #headerActions>
        <button
          type="button"
          class="rounded-md border border-line bg-surface-muted px-2.5 py-1 font-mono text-[0.7rem] text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
          title="点击自动填入高危确认短语"
          @click="grantConfirmation = ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE"
        >
          填入 {{ ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE }}
        </button>
        <BaseButton
          v-if="roleKey || roleName || scopeCodes"
          size="sm"
          variant="ghost"
          @click="clearRoleEditor"
        >
          清空
        </BaseButton>
      </template>

      <AdminToolbar>
        <BaseInput
          v-model="roleKey"
          label="角色 key"
          placeholder="例如：ops_auditor"
        />
        <BaseInput
          v-model="roleName"
          label="角色名称"
          placeholder="例如：运维审计员"
        />
        <BaseInput
          v-model="scopeCodes"
          label="scope codes"
          placeholder="例如：auth:read, system:read"
          hint="逗号分隔"
        />
        <BaseInput
          v-model="grantConfirmation"
          label="高危确认短语"
          :hint="`涉及受保护 scope 或替换 scope 时,须输入 ${ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE}`"
        />
      </AdminToolbar>
      <div class="flex flex-wrap gap-2">
        <BaseButton :loading="saving" @click="createRole">创建</BaseButton>
        <BaseButton variant="secondary" :loading="saving" @click="updateRole">
          更新
        </BaseButton>
        <BaseButton
          variant="secondary"
          :loading="saving"
          @click="replaceScopes"
        >
          替换 scope
        </BaseButton>
      </div>
    </AdminCard>

    <AdminCard title="角色列表">
      <template #headerActions>
        <BaseBadge tone="neutral">共 {{ total }} 个角色</BaseBadge>
      </template>

      <AdminTable>
        <thead>
          <tr>
            <th>角色 key</th>
            <th>名称</th>
            <th>Scope</th>
            <th>关联用户数</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="role in roles"
            :key="role.role_key"
            :class="roleKey === role.role_key ? 'bg-accent-soft/55' : ''"
          >
            <td class="font-mono text-xs font-semibold break-words text-ink">
              {{ role.role_key }}
            </td>
            <td class="font-medium text-ink">{{ role.role_name }}</td>
            <td>
              <div v-if="role.scope_codes.length" class="flex flex-wrap gap-1">
                <template v-for="(code, idx) in role.scope_codes" :key="code">
                  <span
                    class="inline-flex items-center rounded-md border border-line bg-surface-muted/80 px-2 py-0.5 font-mono text-xs text-ink"
                  >
                    {{ code }}
                  </span>
                  <span v-if="idx < role.scope_codes.length - 1" class="sr-only"
                    >,
                  </span>
                </template>
              </div>
              <span v-else class="text-xs text-ink-muted">无</span>
            </td>
            <td class="tabular-nums">
              <BaseBadge tone="neutral">{{
                roleUserCountText(role)
              }}</BaseBadge>
            </td>
            <td>
              <div class="flex flex-wrap gap-1.5">
                <BaseButton
                  size="sm"
                  :variant="roleKey === role.role_key ? 'primary' : 'secondary'"
                  @click="selectRole(role)"
                >
                  选择
                </BaseButton>
                <BaseButton
                  v-if="canManage"
                  size="sm"
                  variant="danger"
                  @click="deleteRole(role.role_key)"
                >
                  删除
                </BaseButton>
              </div>
            </td>
          </tr>
          <tr v-if="!roles.length">
            <td colspan="5" class="!py-10 !text-center text-sm text-ink-muted">
              {{ loading ? '正在读取角色列表…' : '暂无角色记录' }}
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

    <AdminCard
      title="业务角色只读列表"
      description="展示系统注册的业务侧标准角色定义，独立于后台管理角色变更。"
    >
      <AdminTable>
        <thead>
          <tr>
            <th>业务角色 key</th>
            <th>名称</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="role in businessRoles" :key="role.role_key">
            <td class="font-mono text-xs font-semibold break-words">
              {{ role.role_key }}
            </td>
            <td>{{ role.role_name }}</td>
          </tr>
          <tr v-if="!businessRoles.length">
            <td colspan="2" class="!py-8 !text-center text-sm text-ink-muted">
              {{
                businessRolesLoading
                  ? '正在读取业务角色…'
                  : '点击下方按钮读取当前业务角色列表'
              }}
            </td>
          </tr>
        </tbody>
      </AdminTable>
      <AdminToolbar>
        <BaseButton
          variant="secondary"
          :loading="businessRolesLoading"
          @click="loadBusinessRoles"
        >
          查询业务角色
        </BaseButton>
      </AdminToolbar>
    </AdminCard>
  </PageContainer>
</template>

<script setup lang="ts">
import type {
  AdminBusinessRolePayload,
  AdminRolePayload,
} from '~/types/admin-identity'
import {
  ADMIN_IDENTITY_DEFAULT_PAGE_SIZE,
  ADMIN_IDENTITY_GRANT_CONFIRMATION_PHRASE,
} from '~/types/admin-identity'
import { AdminBoundaryPolicy, AuthRole, AuthScope } from '~/types/auth'
import { LOGIN_ROUTE } from '~/types/routes'

const ROLES_PAGE_TITLE = '角色管理'

definePageMeta({
  title: ROLES_PAGE_TITLE,
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredRoles: [AuthRole.Admin],
  requiredScopes: [AuthScope.AuthRead],
  adminBoundaryPolicy: AdminBoundaryPolicy.BusinessAdmin,
})

const authStore = useAuthStore()
const client = createAdminIdentityClient()
const roles = ref<AdminRolePayload[]>([])
const businessRoles = ref<AdminBusinessRolePayload[]>([])
const keyword = ref('')
const roleKey = ref('')
const roleName = ref('')
const scopeCodes = ref('')
const grantConfirmation = ref('')
const total = ref(0)
const offset = ref(0)
const loading = ref(false)
const businessRolesLoading = ref(false)
const saving = ref(false)
const message = ref('')
const messageVariant = ref<'info' | 'success' | 'warning' | 'danger'>('info')

const canManage = computed(() => authStore.canScope(AuthScope.AuthManage))

const scopeCodesFromText = (value: string) => {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

const roleUserCountText = (role: AdminRolePayload) => String(role.user_count)

const clearRoleEditor = () => {
  roleKey.value = ''
  roleName.value = ''
  scopeCodes.value = ''
  grantConfirmation.value = ''
}

const showSuccess = (nextMessage: string) => {
  message.value = nextMessage
  messageVariant.value = 'success'
}

const showError = (error: unknown) => {
  const normalized = error as { message?: string }

  message.value = normalized.message || '角色接口调用失败。'
  messageVariant.value = 'danger'
}

const loadRoles = async () => {
  loading.value = true

  try {
    const page = await client.roles.list({
      keyword: keyword.value,
      offset: offset.value,
    })
    roles.value = page.roles
    total.value = page.total
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
}

const searchRoles = async () => {
  offset.value = 0
  await loadRoles()
}

const resetSearch = async () => {
  keyword.value = ''
  offset.value = 0
  await loadRoles()
}

const changePage = async (nextOffset: number) => {
  offset.value = nextOffset
  await loadRoles()
}

const loadBusinessRoles = async () => {
  businessRolesLoading.value = true

  try {
    const page = await client.businessRoles.list({ keyword: keyword.value })
    businessRoles.value = page.roles
  } catch (error) {
    showError(error)
  } finally {
    businessRolesLoading.value = false
  }
}

const createRole = async () => {
  saving.value = true

  try {
    await client.roles.create({
      role_key: roleKey.value,
      role_name: roleName.value,
      scope_codes: scopeCodesFromText(scopeCodes.value),
      confirmation: grantConfirmation.value || null,
    })
    showSuccess('角色已创建。')
    await loadRoles()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const updateRole = async () => {
  saving.value = true

  try {
    await client.roles.update(roleKey.value, {
      role_name: roleName.value,
    })
    showSuccess('角色已更新。')
    await loadRoles()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const replaceScopes = async () => {
  saving.value = true

  try {
    await client.roles.replaceScopes(roleKey.value, {
      scope_codes: scopeCodesFromText(scopeCodes.value),
      confirmation: grantConfirmation.value,
    })
    showSuccess('角色 scope 已替换。')
    await loadRoles()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const deleteRole = async (nextRoleKey: string) => {
  saving.value = true

  try {
    await client.roles.delete(nextRoleKey)
    showSuccess('角色已删除。')
    await loadRoles()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

const selectRole = (role: AdminRolePayload) => {
  roleKey.value = role.role_key
  roleName.value = role.role_name
  scopeCodes.value = role.scope_codes.join(', ')
  grantConfirmation.value = ''
}

onMounted(() => {
  void loadRoles()
})
</script>
