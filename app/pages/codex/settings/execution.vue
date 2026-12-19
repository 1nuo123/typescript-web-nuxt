<template>
  <section
    class="codex-page mx-auto grid h-full w-full min-w-0 max-w-3xl grid-rows-[auto_auto_minmax(0,1fr)] gap-5 overflow-y-auto p-4 sm:p-6"
  >
    <CodexMobilePageHeader
      title="运行设置"
      :subtitle="workspaceLabel"
      :back-to="returnRoute"
      back-label="返回会话"
    />

    <!-- C03: 手机端不在顶栏下重复 h1 标题；桌面端清晰说明作用项目与生效时机 -->
    <header
      class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4"
    >
      <div class="min-w-0">
        <h1 class="m-0 hidden text-xl font-semibold md:block">运行设置</h1>
        <p class="mt-0 mb-0 text-sm font-medium text-ink md:mt-1">
          作用于项目：{{ workspaceLabel }}
        </p>
        <p class="mt-1 mb-0 text-xs text-ink-muted">
          修改保存并经本机确认后，将在该项目的下一轮对话中生效。
        </p>
      </div>
      <NuxtLink
        v-if="returnRoute"
        :to="returnRoute"
        class="hidden min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink no-underline hover:bg-surface-muted md:inline-flex"
      >
        <ArrowLeft class="size-3.5" aria-hidden="true" />
        返回会话
      </NuxtLink>
    </header>

    <div class="grid content-start gap-5">
      <BaseLoading v-if="loading" label="正在读取运行设置" />
      <AppAlert
        v-else-if="pageError"
        variant="danger"
        title="运行设置不可用"
        :description="pageError"
      >
        <BaseButton size="sm" variant="secondary" @click="loadPreferences"
          >重新读取</BaseButton
        >
      </AppAlert>
      <template v-else-if="draft">
        <!-- C03: 无需改动即可一眼读懂当前本机确认生效的模型、推理强度与访问模式 -->
        <section
          class="grid gap-2 rounded-xl border border-line bg-canvas p-4 text-xs"
          aria-label="当前本机生效配置"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <strong class="text-sm font-semibold text-ink">本机确认配置</strong>
            <BaseBadge :tone="confirmedStateTone">
              {{ confirmedStateLabel }}
            </BaseBadge>
          </div>
          <dl class="m-0 grid gap-2 pt-1 sm:grid-cols-3">
            <div>
              <dt class="text-ink-muted">项目模型</dt>
              <dd class="m-0 mt-0.5 font-medium text-ink">
                {{ confirmedModelDisplay }}
              </dd>
            </div>
            <div>
              <dt class="text-ink-muted">项目推理强度</dt>
              <dd class="m-0 mt-0.5 font-medium text-ink">
                {{ confirmedEffortDisplay }}
              </dd>
            </div>
            <div>
              <dt class="text-ink-muted">项目访问权限</dt>
              <dd class="m-0 mt-0.5 font-medium text-ink">
                {{ permissionPresentation.fullLabel }}
              </dd>
            </div>
          </dl>
          <p v-if="confirmedPreferences?.error" class="m-0 text-xs text-danger">
            {{ confirmedPreferences.error }}
          </p>
          <details class="pt-1 text-ink-muted">
            <summary
              class="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 text-xs hover:text-ink"
            >
              查看底层配置值
            </summary>
            <p class="mt-1 mb-0 font-mono text-[0.6875rem] text-ink-muted">
              sandbox_mode={{
                confirmedPreferences?.sandbox_mode ?? 'unknown'
              }}
              · approval_policy={{
                confirmedPreferences?.approval_policy ?? 'unknown'
              }}
              · applied_state={{
                confirmedPreferences?.applied_state ?? 'unverified'
              }}
            </p>
          </details>
        </section>

        <AppAlert
          v-if="modelCatalog?.state !== 'ready'"
          variant="warning"
          title="主机模型能力未获取"
          description="当前尚未同步本机支持的模型列表，模型与推理强度选项暂不可确认。"
        />
        <AppAlert
          v-if="modelSelectionError"
          variant="warning"
          title="当前选择不可保存"
          :description="modelSelectionError"
        />
        <AppAlert
          v-if="adjustedFields.length"
          variant="warning"
          title="设置已按当前权限调整"
          :description="adjustedFieldLabel"
        />

        <!-- C03: 每个字段就近展示“继承本机 / 本机已确认值”对应关系 -->
        <div class="codex-settings-fields grid gap-4">
          <div class="grid gap-1.5">
            <BaseSelect
              v-if="modelOptions.length"
              :disabled="saving"
              :model-value="draft.requested.model || ''"
              label="模型"
              :options="modelOptions"
              @update:model-value="draft.requested.model = $event || null"
            />
            <p class="m-0 text-xs text-ink-muted">
              {{
                draft.requested.model
                  ? `下一次请求：使用 ${draft.requested.model}（本机确认：${confirmedModelDisplay}）`
                  : `继承本机项目配置（本机确认：${confirmedModelDisplay}）`
              }}
            </p>
          </div>

          <div class="grid gap-1.5">
            <BaseSelect
              v-if="reasoningOptions.length"
              :disabled="saving"
              :model-value="draft.requested.reasoning_effort || ''"
              label="推理强度"
              :options="reasoningOptions"
              @update:model-value="
                draft.requested.reasoning_effort = $event || null
              "
            />
            <p class="m-0 text-xs text-ink-muted">
              {{
                draft.requested.reasoning_effort
                  ? `下一次请求：使用 ${draft.requested.reasoning_effort}（本机确认：${confirmedEffortDisplay}）`
                  : `继承本机推理强度（本机确认：${confirmedEffortDisplay}）`
              }}
            </p>
          </div>

          <div class="grid gap-1.5">
            <BaseSelect
              :disabled="saving"
              :model-value="draft.requested.permission_mode"
              label="访问模式"
              :options="permissionOptions"
              @update:model-value="
                draft.requested.permission_mode =
                  $event as ProjectExecutionOverrides['permission_mode']
              "
            />
            <p class="m-0 text-xs text-ink-muted">
              {{
                draft.requested.permission_mode === 'inherit'
                  ? `继承本机项目配置（本机确认：${permissionPresentation.fullLabel}）`
                  : `下一次请求：${formatCodexRequestedPermissionLabel(draft.requested.permission_mode)}`
              }}
            </p>
            <p
              v-if="!authStore.canScope(AuthScope.CodexFullAccess)"
              class="m-0 text-xs text-ink-muted"
            >
              当前账号缺少完全访问权限。
            </p>
          </div>
        </div>

        <AppAlert
          v-if="saveError"
          variant="danger"
          title="保存失败"
          :description="saveError"
        />
        <AppAlert
          v-else-if="saveFeedback"
          :variant="saveFeedback.variant"
          :title="saveFeedback.title"
          :description="saveFeedback.description"
        />

        <div
          class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
        >
          <span class="text-xs text-ink-muted">
            {{ dirty ? '有未保存修改' : '与当前已保存配置一致' }}
          </span>
          <BaseButton
            :loading="saving"
            :disabled="Boolean(modelSelectionError) || !dirty"
            @click="savePreferences"
          >
            保存运行设置
          </BaseButton>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { normalizeApiError } from '~/utils/errors'
import { AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import {
  CODEX_TASKS_ROUTE,
  LOGIN_ROUTE,
  buildCodexTaskRoute,
  buildCodexTasksRoute,
} from '~/types/routes'
import type {
  ProjectExecutionOverrides,
  CodexWorkspaceExecutionPreferences,
  CodexWorkspaceExecutionPreferencesResult,
  CodexWorkspaceExecutionPreferencesUpdate,
  CodexWorkspacePreferenceAdjustedField,
} from '~/types/codex-workspace'
import {
  formatCodexPermissionPresentation,
  formatCodexRequestedPermissionLabel,
} from '~/utils/codex-presentation'

definePageMeta({
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexOperate],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: 'Codex 运行设置',
})

const route = useRoute()
const authStore = useAuthStore()
const sessionStore = useCodexSessionStore()
const loading = ref(true)
const saving = ref(false)
const pageError = ref('')
const saveError = ref('')
const saveFeedback = ref<{
  variant: 'success' | 'warning'
  title: string
  description: string
} | null>(null)
const adjustedFields = ref<CodexWorkspacePreferenceAdjustedField[]>([])
const draft = ref<CodexWorkspaceExecutionPreferencesUpdate | null>(null)
const draftContext = ref<{ hostId: string; workspaceId: string } | null>(null)
const baseline = ref('')
const confirmedPreferences = ref<CodexWorkspaceExecutionPreferences | null>(
  null,
)
const dirty = computed(
  () => !!draft.value && JSON.stringify(draft.value) !== baseline.value,
)
let loadGeneration = 0
const draftHost = computed(() =>
  draftContext.value
    ? sessionStore.projection.hostsById[draftContext.value.hostId]
    : null,
)

const routeHostId = computed(() =>
  typeof route.query.hostId === 'string' ? route.query.hostId : undefined,
)
const routeWorkspaceId = computed(() =>
  typeof route.query.workspaceId === 'string'
    ? route.query.workspaceId
    : undefined,
)
const returnRoute = computed(() => {
  const candidate = route.query.returnTo
  if (
    typeof candidate === 'string' &&
    (candidate.startsWith(`${CODEX_TASKS_ROUTE}/`) ||
      candidate.startsWith(`${CODEX_TASKS_ROUTE}?`)) &&
    !candidate.includes('\\')
  ) {
    return candidate
  }
  const thread = sessionStore.selectedThread
  if (thread) {
    return buildCodexTaskRoute(thread.upstream_thread_id, {
      hostId: thread.host_id,
      workspaceId: thread.workspace_id,
    })
  }
  return buildCodexTasksRoute({
    hostId: routeHostId.value ?? sessionStore.selectedHostId ?? undefined,
    workspaceId:
      routeWorkspaceId.value ?? sessionStore.selectedWorkspaceId ?? undefined,
  })
})
const workspaceLabel = computed(() => {
  const workspace = draftContext.value
    ? sessionStore.projection.workspacesById[draftContext.value.workspaceId]
    : null
  const host = draftHost.value
  if (!workspace || !host) return '正在定位项目…'
  return `${workspace.display_name}（${host.display_name}）`
})

const permissionPresentation = computed(() =>
  formatCodexPermissionPresentation(confirmedPreferences.value),
)

const confirmedModelDisplay = computed(() => {
  const pref = confirmedPreferences.value
  if (!pref || !permissionPresentation.value.confirmed) return '配置待确认'
  return pref.model || '本机默认模型'
})

const confirmedEffortDisplay = computed(() => {
  const pref = confirmedPreferences.value
  if (!pref || !permissionPresentation.value.confirmed) return '配置待确认'
  return pref.reasoning_effort || '本机默认档位'
})

const confirmedStateLabel = computed(() => {
  if (confirmedPreferences.value?.error) return '本机报告配置异常'
  const state = confirmedPreferences.value?.applied_state
  if (state === 'applied') return '本机已生效'
  if (state === 'next_turn') return '本机已确认 · 下一轮生效'
  if (state === 'saved') return '已保存待生效'
  if (state === 'blocked') return '本机受限'
  return '待本机确认'
})

const confirmedStateTone = computed<
  'neutral' | 'success' | 'warning' | 'danger'
>(() => {
  const state = confirmedPreferences.value?.applied_state
  if (permissionPresentation.value.confirmed) return 'success'
  if (state === 'blocked') return 'danger'
  return 'warning'
})

const modelCatalog = computed(() => draftHost.value?.capabilities.model_catalog)
const selectedModelId = computed(
  () =>
    draft.value?.requested.model ??
    (permissionPresentation.value.confirmed &&
    confirmedPreferences.value?.requested.model === null
      ? confirmedPreferences.value.model
      : null),
)
const selectedModelCapability = computed(() =>
  modelCatalog.value?.models.find(
    (item) => item.model === selectedModelId.value,
  ),
)
const confirmedInheritedEffort = computed(() => {
  const confirmed = confirmedPreferences.value
  return !draft.value?.requested.model &&
    confirmed?.requested.model === null &&
    !confirmed.error &&
    permissionPresentation.value.confirmed &&
    confirmed.requested.reasoning_effort === confirmed.reasoning_effort
    ? confirmed.requested.reasoning_effort
    : null
})
const modelOptions = computed(() => {
  const options = [
    { value: '', label: '继承本机项目配置' },
    ...(modelCatalog.value?.models ?? []).map((item) => ({
      value: item.model,
      label: item.display_name,
    })),
  ]
  if (
    draft.value?.requested.model &&
    !options.some((item) => item.value === draft.value?.requested.model)
  ) {
    options.push({
      value: draft.value.requested.model,
      label: `${draft.value.requested.model}（当前不可用）`,
    })
  }
  return options
})
const reasoningOptions = computed(() => {
  const options = [
    { value: '', label: '继承本机推理强度' },
    ...(selectedModelCapability.value?.reasoning_efforts ?? []).map(
      (value) => ({ value, label: value }),
    ),
  ]
  if (
    draft.value?.requested.reasoning_effort &&
    !options.some(
      (item) => item.value === draft.value?.requested.reasoning_effort,
    )
  ) {
    options.push({
      value: draft.value.requested.reasoning_effort,
      label: `${draft.value.requested.reasoning_effort}（${draft.value.requested.reasoning_effort === confirmedInheritedEffort.value ? '本机已确认' : '当前不可用'}）`,
    })
  }
  return options
})
const modelSelectionError = computed(() => {
  if (
    draft.value?.requested.permission_mode === 'full_access' &&
    !authStore.canScope(AuthScope.CodexFullAccess)
  )
    return '当前账号无法请求完全访问，请改选受限访问或继承本机设置。'
  if (!draft.value?.requested.model && !draft.value?.requested.reasoning_effort)
    return ''
  if (modelCatalog.value?.state !== 'ready')
    return '等待主机模型能力同步后再保存。'
  const model = selectedModelCapability.value
  if (!model) {
    if (
      !draft.value?.requested.model &&
      draft.value?.requested.reasoning_effort === confirmedInheritedEffort.value
    )
      return ''
    return draft.value?.requested.model
      ? '所选模型当前不可用，请选择可用模型。'
      : '继承模型未公布可选档位，请改为继承推理强度。'
  }
  if (
    draft.value?.requested.reasoning_effort &&
    !model.reasoning_efforts.includes(draft.value.requested.reasoning_effort)
  ) {
    return '项目模型不支持所选推理强度。'
  }
  return ''
})
const permissionOptions = computed(() => [
  { value: 'inherit', label: '继承本机项目配置' },
  { value: 'restricted', label: '受限访问 · 仅限项目目录，普通命令需审批' },
  ...(authStore.canScope(AuthScope.CodexFullAccess)
    ? [{ value: 'full_access', label: '完全访问 · 普通命令无需审批' }]
    : []),
])
const adjustedFieldLabel = computed(() =>
  adjustedFields.value
    .map(
      (field) =>
        ({
          model: '模型',
          reasoning_effort: '推理强度',
          sandbox_mode: '沙箱',
          approval_policy: '审批策略',
          capabilities_revision: '主机能力版本',
        })[field],
    )
    .join('、'),
)

const applyResult = (
  result: CodexWorkspaceExecutionPreferencesResult,
): void => {
  const effective = result.effective_preferences
  confirmedPreferences.value = {
    ...effective,
    requested: { ...effective.requested },
  }
  draft.value = {
    expected_revision: effective.local_revision,
    requested: { ...effective.requested },
  }
  adjustedFields.value = result.adjusted_fields
  baseline.value = JSON.stringify(draft.value)
}

const loadPreferences = async (): Promise<void> => {
  const generation = ++loadGeneration
  loading.value = true
  saving.value = false
  draft.value = null
  draftContext.value = null
  saveError.value = ''
  pageError.value = ''
  saveFeedback.value = null
  try {
    const restored = await sessionStore.restoreRouteSelection({
      hostId: routeHostId.value,
      workspaceId: routeWorkspaceId.value,
    })
    if (generation !== loadGeneration) return
    if (!restored) {
      throw new Error(sessionStore.selectionError ?? '项目权威归属恢复失败。')
    }
    const hostId = routeHostId.value ?? sessionStore.selectedHostId
    const workspaceId =
      routeWorkspaceId.value ?? sessionStore.selectedWorkspaceId
    if (!hostId || !workspaceId) throw new Error('缺少明确的项目身份。')
    draftContext.value = { hostId, workspaceId }
    const result = await sessionStore.loadWorkspaceExecutionPreferences()
    if (generation !== loadGeneration) return
    if (!result || result.workspace_id !== workspaceId)
      throw new Error('项目已切换，请重新读取运行设置。')
    applyResult(result)
  } catch (error) {
    if (generation !== loadGeneration) return
    pageError.value = normalizeApiError(error).message
  } finally {
    if (generation === loadGeneration) loading.value = false
  }
}

// C03: 只有在本机明确确认且无错误/阻断时才显示保存成功确认
const savePreferences = async (): Promise<void> => {
  if (
    !draft.value ||
    !draftContext.value ||
    saving.value ||
    !dirty.value ||
    modelSelectionError.value
  )
    return
  const generation = loadGeneration
  saving.value = true
  saveError.value = ''
  saveFeedback.value = null
  try {
    const result = await sessionStore.updateWorkspaceExecutionPreferences(
      draft.value,
      draftContext.value,
    )
    if (generation !== loadGeneration) return
    applyResult(result)
    const effective = result.effective_preferences
    if (effective.error || effective.applied_state === 'blocked') {
      saveFeedback.value = {
        variant: 'warning',
        title: '本机未接受全部更改',
        description:
          effective.error || '当前主机策略限制了部分设置，请核对生效配置。',
      }
    } else if (!permissionPresentation.value.confirmed) {
      saveFeedback.value = {
        variant: 'warning',
        title: '配置已提交，等待本机确认',
        description: '本机确认后将在下一轮使用。',
      }
    } else {
      saveFeedback.value = {
        variant: 'success',
        title: '运行设置已由本机确认',
        description: '新的模型与访问模式将在下一轮生效。',
      }
    }
  } catch (error) {
    if (generation === loadGeneration)
      saveError.value = normalizeApiError(error).message
  } finally {
    if (generation === loadGeneration) saving.value = false
  }
}

onMounted(() => {
  void loadPreferences()
})
const confirmLeave = () =>
  !dirty.value || window.confirm('运行设置尚未保存，是否放弃修改？')
onBeforeRouteLeave(() => confirmLeave())
onBeforeRouteUpdate(() => confirmLeave())
watch([routeHostId, routeWorkspaceId], () => void loadPreferences())
onBeforeUnmount(() => {
  loadGeneration += 1
})
</script>
