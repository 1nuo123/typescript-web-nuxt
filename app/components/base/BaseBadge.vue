<template>
  <span
    class="inline-flex min-h-6 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-none tracking-tight"
    :class="toneClasses[tone]"
  >
    <slot />
  </span>
</template>

<script setup lang="ts">
type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

withDefaults(
  defineProps<{
    tone?: BadgeTone
  }>(),
  {
    tone: 'neutral',
  },
)

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'border-line bg-surface-muted text-ink-muted',
  primary: 'border-accent/20 bg-accent-soft text-accent',
  success: 'border-success/20 bg-success-soft text-success',
  warning: 'border-warning/25 bg-warning-soft/85 text-warning',
  danger: 'border-danger/25 bg-danger-soft/85 text-danger',
}
</script>
