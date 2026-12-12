<template>
  <form
    class="codex-composer flex min-w-0 max-w-full items-end gap-2 p-2 transition"
    @submit.prevent="submit"
  >
    <label class="sr-only" :for="inputId">发送给 Codex</label>
    <textarea
      :id="inputId"
      ref="textarea"
      v-model="draft"
      rows="1"
      :disabled="disabled"
      :readonly="submitting"
      :placeholder="placeholder"
      class="block min-w-0 flex-1 resize-none border-0 bg-transparent px-3 py-2 text-base leading-6 text-ink outline-none placeholder:text-ink-muted focus:ring-0"
      @keydown.enter="onEnter"
    />
    <slot name="interrupt" />
    <button
      v-if="!$slots.interrupt || draft.trim()"
      type="submit"
      class="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-surface hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-35"
      :disabled="disabled || submitting || !draft.trim()"
      :title="disabled ? disabledReason : submitLabel"
      :aria-busy="submitting"
      @mousedown.prevent
    >
      <LoaderCircle
        v-if="submitting"
        class="size-5 animate-spin"
        aria-hidden="true"
      />
      <CornerDownRight
        v-else-if="activeTurn"
        class="size-5"
        aria-hidden="true"
      />
      <ArrowUp v-else class="size-5" aria-hidden="true" />
      <span class="sr-only">{{ submitLabel }}</span>
    </button>
  </form>
</template>

<script setup lang="ts">
import { ArrowUp, CornerDownRight, LoaderCircle } from '@lucide/vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    disabled?: boolean
    disabledReason?: string
    submitting?: boolean
    activeTurn?: boolean
  }>(),
  {
    disabled: false,
    disabledReason: undefined,
    submitting: false,
    activeTurn: false,
  },
)
const emit = defineEmits<{
  'update:modelValue': [value: string]
  submit: [message: string]
  'before-height-change': []
  'height-change': []
}>()
const inputId = useId()
const { isMobile } = useBreakpoints()
const usesTouchKeyboard = (): boolean =>
  isMobile.value || Boolean(window.matchMedia?.('(pointer: coarse)').matches)
const textarea = ref<HTMLTextAreaElement | null>(null)
const draft = computed({
  get: () => props.modelValue,
  set: (value: string) => emit('update:modelValue', value),
})
const submitLabel = computed(() =>
  props.submitting ? '发送中' : props.activeTurn ? '追加指令' : '发送',
)
const placeholder = computed(() =>
  props.disabled
    ? (props.disabledReason ?? '主机离线，草稿会保留在当前页面。')
    : props.activeTurn
      ? '追加指令…'
      : '给 Codex 发消息…',
)

const { resizeTextarea } = useCodexComposerViewport({
  textarea,
  content: draft,
  onBeforeHeightChange: () => emit('before-height-change'),
  onHeightChange: () => emit('height-change'),
})

const blurInput = (): void => {
  if (usesTouchKeyboard()) textarea.value?.blur()
}

defineExpose({ blurInput, resizeTextarea })

const submit = (): void => {
  const message = draft.value.trim()
  if (!message || props.disabled || props.submitting) return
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
</script>
