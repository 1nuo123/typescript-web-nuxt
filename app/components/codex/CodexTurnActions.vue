<template>
  <button
    type="button"
    class="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-55"
    :disabled="interrupting || Boolean(disabledReason)"
    :title="disabledReason || '中断本轮执行'"
    :aria-label="interrupting ? '正在中断本轮' : '中断本轮'"
    :aria-busy="interrupting"
    @click="$emit('interrupt')"
  >
    <LoaderCircle
      v-if="interrupting"
      class="size-3.5 animate-spin"
      aria-hidden="true"
    />
    <Square v-else class="size-3" fill="currentColor" aria-hidden="true" />
    <span>{{ interrupting ? '中断中…' : '中断本轮' }}</span>
  </button>
</template>

<script setup lang="ts">
import { LoaderCircle, Square } from '@lucide/vue'

defineProps<{ interrupting: boolean; disabledReason: string | null }>()
defineEmits<{ interrupt: [] }>()
</script>
