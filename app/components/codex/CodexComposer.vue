<template>
  <div class="grid min-w-0 max-w-full gap-1">
    <form
      class="codex-composer flex min-w-0 max-w-full items-end gap-1.5 p-2 transition"
      @submit.prevent="submit"
    >
      <label class="sr-only" :for="inputId">发送给 Codex</label>
      <textarea
        :id="inputId"
        ref="textarea"
        v-model="draft"
        rows="1"
        :disabled="disabled"
        :placeholder="placeholder"
        class="block min-w-0 flex-1 resize-none border-0 bg-transparent px-3 py-2 text-[0.9375rem] leading-6 text-ink outline-none placeholder:text-ink-muted focus:ring-0 sm:text-base"
        @pointerdown="touchInput = $event.pointerType === 'touch'"
        @focus="handleFocus"
        @blur="endFocus"
        @keydown.enter="onEnter"
      />

      <!-- L01: 长草稿或低高度横屏提供全屏编写入口，退出后保留原稿和阅读位置 -->
      <button
        v-if="showFullscreenTrigger && !disabled"
        type="button"
        class="grid size-10 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
        title="全屏编写"
        aria-label="全屏编写"
        @mousedown.prevent
        @click="openFullscreenEditor"
      >
        <Maximize2 class="size-4" aria-hidden="true" />
      </button>

      <!-- S06: 右端固定为发送/追加按钮，绝不因有无文字在中断与发送之间互换坐标 -->
      <button
        type="submit"
        class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-medium text-surface hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
        :class="activeTurn ? 'min-w-20 px-2' : 'size-10 px-0'"
        :disabled="effectiveSubmitDisabled"
        :title="effectiveSubmitTitle"
        :aria-label="submitLabel"
        :aria-busy="submitting"
        @mousedown.prevent
      >
        <LoaderCircle
          v-if="submitting"
          class="size-4.5 animate-spin"
          aria-hidden="true"
        />
        <CornerDownRight
          v-else-if="activeTurn"
          class="size-4"
          aria-hidden="true"
        />
        <ArrowUp v-else class="size-4.5" aria-hidden="true" />
        <span v-if="activeTurn && !submitting">追加到本轮</span>
        <span v-else class="sr-only">{{ submitLabel }}</span>
      </button>
    </form>

    <!-- S06 & S09: 轮次结束过渡提示与首次聚焦按键提示 -->
    <div
      v-if="turnEndedDraftNotice || showKeyboardHint"
      class="flex flex-wrap items-center justify-between gap-2 px-3 text-[0.6875rem] text-ink-muted"
    >
      <span v-if="turnEndedDraftNotice" role="status" aria-live="polite">
        本轮已结束，当前草稿将作为下一轮发送（不会自动发送）。
      </span>
      <span v-if="showKeyboardHint" class="ml-auto">
        {{ keyboardHintText }}
      </span>
    </div>

    <!-- L01: 全屏编写弹层，低高度横屏可舒适编辑长指令 -->
    <BaseModal
      :open="fullscreenOpen"
      title="全屏编写"
      size="lg"
      @close="closeFullscreenEditor"
    >
      <div class="grid gap-3">
        <textarea
          ref="fullscreenTextarea"
          v-model="draft"
          aria-label="全屏编辑指令"
          :disabled="disabled"
          rows="10"
          class="min-h-[45dvh] w-full resize-y rounded-xl border border-line bg-canvas p-3 text-[0.9375rem] leading-6 text-ink outline-none focus:border-line-strong"
          :placeholder="placeholder"
        />
      </div>
      <template #footer>
        <BaseButton
          variant="secondary"
          size="sm"
          @click="closeFullscreenEditor"
        >
          完成返回
        </BaseButton>
        <BaseButton
          size="sm"
          :disabled="effectiveSubmitDisabled"
          :loading="submitting"
          @click="submitFromFullscreen"
        >
          {{ submitLabel }}
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>

<script setup lang="ts">
import { ArrowUp, CornerDownRight, LoaderCircle, Maximize2 } from '@lucide/vue'
import type { CodexComposerSelectionSnapshot } from '~/stores/codex-ui'

const props = withDefaults(
  defineProps<{
    modelValue: string
    disabled?: boolean
    disabledReason?: string
    submitDisabled?: boolean
    submitDisabledReason?: string
    submitting?: boolean
    activeTurn?: boolean
    autoFocusDesktop?: boolean
  }>(),
  {
    disabled: false,
    disabledReason: undefined,
    submitDisabled: false,
    submitDisabledReason: undefined,
    submitting: false,
    activeTurn: false,
    autoFocusDesktop: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  submit: [message: string]
  'before-height-change': []
  'height-change': []
}>()

const inputId = useId()
const { isMobile, isCoarsePointer, isLowHeight } = useBreakpoints()
const touchInput = ref(false)
const usesTouchKeyboard = (): boolean =>
  touchInput.value ||
  isCoarsePointer.value ||
  (isMobile.value &&
    !(import.meta.client && window.matchMedia?.('(pointer: fine)').matches))

const textarea = ref<HTMLTextAreaElement | null>(null)
const fullscreenTextarea = ref<HTMLTextAreaElement | null>(null)
const fullscreenOpen = ref(false)
const firstFocus = ref(false)
const hasFocusedOnce = ref(false)
const turnEndedDraftNotice = ref(false)

const draft = computed({
  get: () => props.modelValue,
  set: (value: string) => emit('update:modelValue', value),
})

// S06: 运行自然结束时若输入框仍有未发追加内容，明确提示已切回下一轮且不自动发送
watch(
  () => props.activeTurn,
  (active, wasActive) => {
    if (wasActive && !active && draft.value.trim()) {
      turnEndedDraftNotice.value = true
      return
    }
    if (active) {
      turnEndedDraftNotice.value = false
    }
  },
)

watch(draft, (value) => {
  if (!value.trim()) {
    turnEndedDraftNotice.value = false
  }
})

const submitLabel = computed(() =>
  props.submitting ? '发送中' : props.activeTurn ? '追加到本轮' : '发送',
)

const effectiveSubmitDisabled = computed(
  () =>
    props.disabled ||
    props.submitDisabled ||
    props.submitting ||
    !draft.value.trim(),
)

const effectiveSubmitTitle = computed(() => {
  if (props.disabled) return props.disabledReason || '当前不可输入'
  if (props.submitDisabled) {
    return props.submitDisabledReason || props.disabledReason || '暂不可提交'
  }
  if (props.submitting) return '上一条发送中，可先继续编辑下一条'
  return submitLabel.value
})

const placeholder = computed(() =>
  props.disabled
    ? (props.disabledReason ?? '当前电脑离线，草稿会保留在当前页面。')
    : props.activeTurn
      ? '追加到本轮…'
      : '给 Codex 发消息…',
)

const { resizeTextarea, isOverflowing } = useCodexComposerViewport({
  textarea,
  content: draft,
  onBeforeHeightChange: () => emit('before-height-change'),
  onHeightChange: () => emit('height-change'),
})

const showFullscreenTrigger = computed(
  () =>
    isOverflowing.value ||
    (isLowHeight.value && draft.value.length > 0) ||
    draft.value.split('\n').length >= 4,
)

const showKeyboardHint = computed(
  () => firstFocus.value && !props.disabled && !isLowHeight.value,
)

const keyboardHintText = computed(() =>
  usesTouchKeyboard()
    ? '回车换行 · 点击按钮或 Ctrl+Enter 发送'
    : 'Enter 发送 · Shift+Enter 换行',
)

const handleFocus = (): void => {
  firstFocus.value = !hasFocusedOnce.value
  hasFocusedOnce.value = true
}

const endFocus = () => {
  firstFocus.value = false
}

const openFullscreenEditor = async (): Promise<void> => {
  const selection = getSelectionSnapshot()
  fullscreenOpen.value = true
  await nextTick()
  fullscreenTextarea.value?.focus()
  fullscreenTextarea.value?.setSelectionRange(selection.start, selection.end)
}

const closeFullscreenEditor = async (): Promise<void> => {
  const selection = getSelectionSnapshot()
  fullscreenOpen.value = false
  await restoreSelectionSnapshot({
    ...selection,
    focused: !usesTouchKeyboard(),
  })
}

const submitFromFullscreen = (): void => {
  if (effectiveSubmitDisabled.value) return
  fullscreenOpen.value = false
  submit()
}

const focusInput = (): void => {
  if (!usesTouchKeyboard()) {
    textarea.value?.focus()
  }
}

const blurInput = (): void => {
  if (usesTouchKeyboard()) textarea.value?.blur()
}

const getSelectionSnapshot = (): CodexComposerSelectionSnapshot => {
  const el = fullscreenOpen.value ? fullscreenTextarea.value : textarea.value
  return {
    start: el?.selectionStart ?? draft.value.length,
    end: el?.selectionEnd ?? draft.value.length,
    focused: Boolean(el && document.activeElement === el),
  }
}

const restoreSelectionSnapshot = async (
  snapshot: CodexComposerSelectionSnapshot,
): Promise<void> => {
  await nextTick()
  const el = textarea.value
  if (!el) return
  const max = el.value.length
  const start = Math.min(Math.max(0, snapshot.start), max)
  const end = Math.min(Math.max(start, snapshot.end), max)
  if (snapshot.focused && !usesTouchKeyboard()) {
    el.focus()
  }
  try {
    el.setSelectionRange(start, end)
  } catch {
    // 部分不可聚焦输入态忽略选区恢复
  }
  resizeTextarea()
}

defineExpose({
  blurInput,
  focusInput,
  resizeTextarea,
  getSelectionSnapshot,
  restoreSelectionSnapshot,
})

const submit = (): void => {
  const message = draft.value.trim()
  if (!message || effectiveSubmitDisabled.value) return
  turnEndedDraftNotice.value = false
  emit('submit', message)
}

const onEnter = (event: KeyboardEvent): void => {
  // Safari 确认中文候选词时可能先结束 composition，再触发 keydown。
  if (event.isComposing || event.keyCode === 229) return
  if (event.shiftKey || event.altKey) return
  if (!event.metaKey && !event.ctrlKey && usesTouchKeyboard()) return
  event.preventDefault()
  if (!event.repeat) submit()
}

const focusNewDraft = () => {
  if (props.autoFocusDesktop && !props.disabled && !usesTouchKeyboard())
    void nextTick(focusInput)
}
onMounted(focusNewDraft)
watch(() => props.autoFocusDesktop, focusNewDraft, { flush: 'post' })
</script>
