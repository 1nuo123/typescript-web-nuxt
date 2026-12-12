<template>
  <button
    type="button"
    class="grid size-10 shrink-0 place-items-center rounded-full border border-line text-ink hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
    :disabled="interrupting || Boolean(disabledReason)"
    :title="disabledReason || '中断当前会话'"
    :aria-label="interrupting ? '中断中' : '中断'"
    :aria-busy="interrupting"
    @click="$emit('interrupt')"
  >
    <LoaderCircle
      v-if="interrupting"
      class="size-5 animate-spin"
      aria-hidden="true"
    />
    <Square v-else class="size-4" fill="currentColor" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { LoaderCircle, Square } from '@lucide/vue'

defineProps<{ interrupting: boolean; disabledReason: string | null }>()
defineEmits<{ interrupt: [] }>()
</script>
