<template>
  <header
    class="codex-conversation-header relative flex min-w-0 items-center gap-1.5 border-b border-line bg-surface px-2.5 py-2 sm:gap-2.5 sm:px-4"
  >
    <NuxtLink
      :to="tasksRoute"
      class="grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted no-underline hover:bg-surface-muted hover:text-ink md:hidden"
      title="返回会话列表"
      aria-label="返回会话列表"
    >
      <ChevronLeft class="size-5" aria-hidden="true" />
    </NuxtLink>

    <!-- L02 & S03: 可收缩的标题（可轻点查看完整标题与电脑/项目/模型详情）与固定不可挤掉的状态标识 -->
    <div class="min-w-0 flex-1">
      <h1 class="sr-only">{{ formattedTitle.full }}</h1>
      <div class="flex min-w-0 items-center gap-1.5">
        <button
          ref="infoTrigger"
          type="button"
          class="flex min-h-8 min-w-0 max-w-full items-center gap-1 rounded-md px-1 text-left hover:bg-surface-muted/70"
          :aria-label="formattedTitle.full"
          :aria-expanded="infoOpen"
          :title="formattedTitle.full"
          @click="infoOpen = !infoOpen"
        >
          <span
            class="m-0 min-w-0 truncate text-[0.9375rem] leading-5 font-semibold text-ink"
          >
            {{ headerTitleText }}
          </span>
          <ChevronDown
            class="size-3.5 shrink-0 text-ink-muted transition-transform"
            :class="infoOpen ? 'rotate-180' : ''"
            aria-hidden="true"
          />
        </button>

        <!-- L02 & F05: 窄屏绝不截断的关键运行状态 -->
        <BaseBadge
          :tone="statusPresentation.tone"
          class="shrink-0"
          :aria-label="`会话状态：${statusPresentation.label}`"
        >
          <LoaderCircle
            v-if="statusPresentation.isRunning"
            class="size-3 animate-spin"
            aria-hidden="true"
          />
          <ShieldAlert
            v-else-if="statusPresentation.key === 'awaiting_approval'"
            class="size-3"
            aria-hidden="true"
          />
          <AlertCircle
            v-else-if="statusPresentation.key === 'failed'"
            class="size-3"
            aria-hidden="true"
          />
          <span>{{ statusPresentation.label }}</span>
        </BaseBadge>
      </div>

      <p
        class="mt-0.5 mb-0 flex min-w-0 items-center gap-1 truncate px-1 text-xs leading-[1.125rem] text-ink-muted"
      >
        <span class="truncate">{{ workspaceDisplayName }}</span>
        <span v-if="hostDisplayName" class="hidden truncate sm:inline">
          · {{ hostDisplayName }}
        </span>
        <span v-if="effectiveExecutionLabel" class="hidden truncate md:inline">
          · {{ effectiveExecutionLabel }}
        </span>
        <span
          v-if="transientSyncLabel"
          class="inline-flex shrink-0 items-center gap-1 text-accent"
        >
          ·
          <LoaderCircle class="size-3 animate-spin" aria-hidden="true" />
          {{ transientSyncLabel }}
        </span>
      </p>
    </div>

    <!-- L02: 等待审批或失败时保留带文字的显式入口 -->
    <button
      v-if="pendingCount > 0"
      type="button"
      class="hidden sm:inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-warning/30 bg-warning-soft px-2.5 text-xs font-semibold text-warning hover:brightness-95"
      aria-label="查看待审批请求"
      @click="openApprovalsContext"
    >
      <ShieldAlert class="size-3.5 shrink-0" aria-hidden="true" />
      <span>待审批 {{ pendingCount }}</span>
    </button>

    <button
      type="button"
      class="relative grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink sm:size-9"
      title="会话上下文"
      :aria-label="pendingCount ? '会话上下文，查看待审批请求' : '会话上下文'"
      @click="openContext"
    >
      <PanelRight class="size-4.5 sm:size-4" aria-hidden="true" />
    </button>

    <NuxtLink
      v-if="canOperate && resolvedWorkspaceId"
      :to="executionSettingsRoute"
      class="hidden size-9 shrink-0 place-items-center rounded-lg text-ink-muted no-underline hover:bg-surface-muted hover:text-ink sm:grid"
      title="运行设置"
      aria-label="运行设置"
    >
      <Settings2 class="size-4" aria-hidden="true" />
    </NuxtLink>

    <details
      v-if="thread && canOperate"
      ref="menuDetails"
      class="relative shrink-0"
    >
      <summary
        ref="menuSummary"
        class="grid size-11 list-none place-items-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink sm:size-9"
        title="会话菜单"
        aria-label="会话菜单"
      >
        <Ellipsis class="size-4.5 sm:size-4" aria-hidden="true" />
      </summary>
      <div
        class="absolute max-h-[calc(var(--codex-vvh,100dvh)-5rem)] overflow-y-auto top-12 right-0 z-50 grid w-48 rounded-lg border border-line bg-elevated p-1.5 text-xs shadow-pop sm:top-10"
      >
        <button
          type="button"
          class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-left hover:bg-surface-muted sm:min-h-9"
          @click="beginRename"
        >
          <Pencil class="size-3.5" aria-hidden="true" />重命名
        </button>
        <button
          type="button"
          class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-left hover:bg-surface-muted disabled:opacity-50 sm:min-h-9"
          :disabled="pinning"
          @click="togglePin"
        >
          <LoaderCircle
            v-if="pinning"
            class="size-3.5 animate-spin"
            aria-hidden="true"
          />
          <PinOff
            v-else-if="thread.is_pinned"
            class="size-3.5"
            aria-hidden="true"
          />
          <Pin v-else class="size-3.5" aria-hidden="true" />
          {{ thread.is_pinned ? '取消置顶' : '置顶' }}
        </button>
        <NuxtLink
          v-if="canOperate && resolvedWorkspaceId"
          :to="executionSettingsRoute"
          class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-ink no-underline hover:bg-surface-muted sm:hidden"
          @click="closeMenu(false)"
        >
          <Settings2 class="size-3.5" aria-hidden="true" />运行设置
        </NuxtLink>

        <!-- L06: 压缩上下文与归档和重命名、置顶清晰分组 -->
        <div class="my-1 border-t border-line" role="separator" />

        <button
          v-if="canCompact"
          type="button"
          class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-left hover:bg-surface-muted disabled:opacity-50 sm:min-h-9"
          :disabled="activeTurn || compacting"
          @click="handleCompact"
        >
          <Minimize2 class="size-3.5" aria-hidden="true" />{{
            compacting ? '压缩中…' : '压缩上下文'
          }}
        </button>
        <button
          type="button"
          class="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-left hover:bg-surface-muted disabled:opacity-50 sm:min-h-9"
          :disabled="archiving || Boolean(archiveBlockReason)"
          :title="archiveBlockReason || undefined"
          @click="toggleArchive"
        >
          <LoaderCircle
            v-if="archiving"
            class="size-3.5 animate-spin"
            aria-hidden="true"
          />
          <ArchiveRestore
            v-else-if="thread.archived"
            class="size-3.5"
            aria-hidden="true"
          />
          <Archive v-else class="size-3.5" aria-hidden="true" />
          {{
            archiving
              ? thread.archived
                ? '恢复中…'
                : '归档中…'
              : thread.archived
                ? '恢复会话'
                : '归档会话'
          }}
        </button>
      </div>
    </details>

    <!-- S03 & L02: 一次点击查看完整标题、主机、项目与模型配置 -->
    <div
      v-if="infoOpen"
      ref="infoPopover"
      class="absolute max-h-[calc(var(--codex-vvh,100dvh)-6rem)] overflow-y-auto top-full right-3 left-3 z-40 mt-1 grid gap-2 rounded-xl border border-line bg-elevated p-3.5 text-xs shadow-pop sm:right-auto sm:left-16 sm:w-[min(28rem,calc(100vw-5rem))]"
      role="region"
      aria-label="会话完整信息"
    >
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <p class="m-0 text-[0.6875rem] text-ink-muted">完整标题</p>
          <p
            class="mt-0.5 mb-0 break-words text-sm leading-5 font-medium text-ink"
          >
            {{ formattedTitle.full }}
          </p>
        </div>
        <button
          type="button"
          class="grid size-8 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-surface-muted hover:text-ink"
          aria-label="关闭详情"
          @click="infoOpen = false"
        >
          <X class="size-4" aria-hidden="true" />
        </button>
      </div>
      <dl class="m-0 grid gap-1.5 border-t border-line pt-2 sm:grid-cols-2">
        <div>
          <dt class="text-ink-muted">电脑</dt>
          <dd class="m-0 break-words font-medium text-ink">
            {{ hostDisplayName || '定位中…' }}
          </dd>
        </div>
        <div>
          <dt class="text-ink-muted">项目</dt>
          <dd class="m-0 break-words font-medium text-ink">
            {{ workspaceDisplayName }}
          </dd>
        </div>
        <div>
          <dt class="text-ink-muted">模型与强度</dt>
          <dd class="m-0 break-words font-medium text-ink">
            {{ effectiveExecutionLabel || '跟随项目配置' }}
          </dd>
        </div>
        <div>
          <dt class="text-ink-muted">状态</dt>
          <dd class="m-0 font-medium text-ink">
            {{ statusPresentation.label }}
          </dd>
        </div>
      </dl>
    </div>

    <CodexConversationRenameDialog
      :open="renameOpen"
      :thread="thread"
      @close="closeRename"
    />
  </header>
</template>

<script setup lang="ts">
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  Ellipsis,
  LoaderCircle,
  Minimize2,
  PanelRight,
  Pencil,
  Pin,
  PinOff,
  Settings2,
  ShieldAlert,
  X,
} from '@lucide/vue'
import { CodexRealtimeConnectionStatus } from '~/types/codex-realtime'
import {
  buildCodexExecutionSettingsRoute,
  buildCodexTasksRoute,
} from '~/types/routes'
import { CodexContextView } from '~/stores/codex-ui'
import {
  formatCodexThreadTitle,
  resolveCodexThreadStatus,
} from '~/utils/codex-presentation'

const props = withDefaults(
  defineProps<{
    activeTurn: boolean
    compacting: boolean
    canCompact: boolean
    canOperate: boolean
    restoring?: boolean
    routeHostId?: string
    routeWorkspaceId?: string
  }>(),
  {
    restoring: false,
    routeHostId: undefined,
    routeWorkspaceId: undefined,
  },
)

const emit = defineEmits<{
  compact: []
  'open-context': [view: CodexContextView, selectedItemId?: string]
  'archive-error': [message: string]
}>()

const sessionStore = useCodexSessionStore()
const approvalStore = useCodexApprovalsStore()
const realtimeStore = useCodexRealtimeStore()
const currentRoute = useRoute()
const thread = computed(() => {
  const selected = sessionStore.selectedThread
  return currentRoute.params.threadId &&
    currentRoute.params.threadId !== selected?.upstream_thread_id
    ? null
    : selected
})
const renameOpen = ref(false)
const infoOpen = ref(false)
const pinning = ref(false)
const archiveBlockReason = computed(
  () => thread.value && sessionStore.archiveBlockReasonFor(thread.value),
)
const archiving = computed(
  () =>
    !!thread.value &&
    Boolean(sessionStore.archivingByThreadId[thread.value.upstream_thread_id]),
)
const menuDetails = ref<HTMLDetailsElement | null>(null)
const menuSummary = ref<HTMLElement | null>(null)
const infoTrigger = ref<HTMLButtonElement | null>(null)
const infoPopover = ref<HTMLElement | null>(null)

const closeMenu = (restoreFocus = false) => {
  const wasOpen = Boolean(menuDetails.value?.open)
  if (menuDetails.value) {
    menuDetails.value.open = false
  }
  if (restoreFocus && wasOpen) {
    menuSummary.value?.focus()
  }
}

const resolvedHostId = computed(
  () => props.routeHostId ?? sessionStore.selectedHostId ?? undefined,
)
const resolvedWorkspaceId = computed(
  () => props.routeWorkspaceId ?? sessionStore.selectedWorkspaceId ?? undefined,
)

// C01: 恢复期间优先从已有投影读取项目与电脑，绝不短暂闪现“未选择项目”
const resolvedHost = computed(() =>
  resolvedHostId.value
    ? (sessionStore.projection.hostsById[resolvedHostId.value] ?? null)
    : null,
)
const resolvedWorkspace = computed(() =>
  resolvedWorkspaceId.value
    ? (sessionStore.projection.workspacesById[resolvedWorkspaceId.value] ??
      null)
    : null,
)

const workspaceDisplayName = computed(() => {
  if (resolvedWorkspace.value) return resolvedWorkspace.value.display_name
  if (props.restoring || resolvedWorkspaceId.value) return '正在定位项目…'
  return '未选择项目'
})

const hostDisplayName = computed(() => resolvedHost.value?.display_name ?? '')

const formattedTitle = computed(() =>
  thread.value
    ? formatCodexThreadTitle(thread.value, 48)
    : {
        summary: props.restoring ? '正在恢复会话…' : '正在同步会话',
        full: props.restoring ? '正在恢复会话…' : '正在同步会话',
        isSummarized: false,
      },
)

const headerTitleText = computed(() => formattedTitle.value.summary)

const tasksRoute = computed(() =>
  buildCodexTasksRoute({
    hostId: resolvedHostId.value,
    workspaceId: resolvedWorkspaceId.value,
    archived: sessionStore.showArchivedThreads,
    searchTerm: sessionStore.threadSearchTerm,
  }),
)

const executionSettingsRoute = computed(() =>
  buildCodexExecutionSettingsRoute({
    returnTo: currentRoute.fullPath,
    hostId: resolvedHostId.value,
    workspaceId: resolvedWorkspaceId.value,
  }),
)

const pendingCount = computed(() =>
  thread.value
    ? approvalStore.pendingForThread(thread.value.upstream_thread_id).length
    : 0,
)

const statusPresentation = computed(() => {
  const status = resolveCodexThreadStatus(thread.value, pendingCount.value)
  const phase = sessionStore.selectedSubmissionPhase
  if (
    !thread.value ||
    !phase ||
    status.key === 'awaiting_approval' ||
    status.key === 'archived'
  )
    return status
  if (phase === 'failed')
    return {
      ...status,
      key: 'failed',
      label: '发送失败',
      tone: 'danger' as const,
      isRunning: false,
    }
  if (phase === 'unconfirmed')
    return {
      ...status,
      label: '待确认',
      tone: 'warning' as const,
      isRunning: false,
    }
  return {
    ...status,
    key: 'running',
    label: phase === 'sending' ? '发送中' : '已提交',
    tone: 'primary' as const,
    isRunning: true,
  }
})

const effectiveExecutionLabel = computed(() => {
  const model = thread.value?.model
  const effort = thread.value?.reasoning_effort
  if (!model && !effort) return ''
  return [model, effort].filter(Boolean).join(' · ')
})

// C02: 短暂同步态温和收进页头连接标志，不盖住标题
const transientSyncLabel = computed(() => {
  if (realtimeStore.status === CodexRealtimeConnectionStatus.Resyncing) {
    return '同步中'
  }
  if (realtimeStore.status === CodexRealtimeConnectionStatus.Connecting) {
    return '连接中'
  }
  return ''
})

const openContext = (): void => {
  closeMenu()
  infoOpen.value = false
  const view = pendingCount.value
    ? CodexContextView.Approvals
    : CodexContextView.Changes
  emit('open-context', view)
}

const openApprovalsContext = (): void => {
  closeMenu()
  infoOpen.value = false
  emit('open-context', CodexContextView.Approvals)
}

const beginRename = (): void => {
  if (!thread.value) return
  closeMenu(true)
  renameOpen.value = true
}

const closeRename = (): void => {
  renameOpen.value = false
}

const handleCompact = (): void => {
  closeMenu()
  emit('compact')
}

const togglePin = async (): Promise<void> => {
  if (!thread.value || pinning.value) return
  pinning.value = true
  try {
    await sessionStore.updateThreadPin(thread.value, !thread.value.is_pinned)
    closeMenu(true)
  } catch (error) {
    emit(
      'archive-error',
      error instanceof Error ? error.message : '置顶状态更新失败，请重试。',
    )
  } finally {
    pinning.value = false
  }
}

const toggleArchive = async (): Promise<void> => {
  if (!props.canOperate || !thread.value || archiving.value) return
  try {
    if (thread.value.archived) await sessionStore.unarchiveThread(thread.value)
    else await sessionStore.archiveThread(thread.value)
    closeMenu(true)
  } catch (error) {
    emit(
      'archive-error',
      error instanceof Error ? error.message : '归档状态更新失败，请重试。',
    )
  }
}

watch(
  () => currentRoute.params.threadId,
  () => {
    closeMenu()
    infoOpen.value = false
    closeRename()
  },
)
const handlePointerDown = (event: PointerEvent) => {
  const target = event.target as Node
  if (menuDetails.value?.open && !menuDetails.value.contains(target)) {
    closeMenu(false)
  }
  if (
    infoOpen.value &&
    infoPopover.value &&
    !infoPopover.value.contains(target) &&
    !infoTrigger.value?.contains(target)
  ) {
    infoOpen.value = false
  }
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  if (menuDetails.value?.open) {
    event.preventDefault()
    closeMenu(true)
    return
  }
  if (infoOpen.value) {
    event.preventDefault()
    infoOpen.value = false
    infoTrigger.value?.focus()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handlePointerDown)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handlePointerDown)
  window.removeEventListener('keydown', handleKeydown)
  closeRename()
})
</script>
