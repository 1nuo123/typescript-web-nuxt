<template>
  <section
    class="flex min-w-0 items-start gap-3 overflow-hidden rounded-xl border px-4 py-3.5"
    :class="[`app-alert app-alert--${variant}`, surfaceClasses[variant]]"
    :role="alertRole"
  >
    <component
      :is="iconMap[variant]"
      class="mt-0.5 size-4 shrink-0"
      :class="iconClasses[variant]"
      aria-hidden="true"
    />
    <div class="grid min-w-0 flex-1 gap-1">
      <p v-if="title" class="m-0 text-sm font-semibold leading-snug text-ink">
        {{ title }}
      </p>
      <p
        v-if="description"
        class="m-0 text-[0.8125rem] leading-relaxed text-ink-muted"
      >
        {{ description }}
      </p>
      <div v-if="$slots.default" class="mt-1.5 flex flex-wrap gap-2">
        <slot />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, TriangleAlert } from '@lucide/vue'

type AlertVariant = 'info' | 'success' | 'warning' | 'danger'

const props = withDefaults(
  defineProps<{
    title?: string
    description?: string
    variant?: AlertVariant
  }>(),
  {
    title: '',
    description: '',
    variant: 'info',
  },
)

const surfaceClasses: Record<AlertVariant, string> = {
  info: 'border-line bg-surface-muted/75',
  success:
    'border-success/25 bg-[color-mix(in_srgb,var(--ui-success-soft)_62%,var(--ui-surface))]',
  warning:
    'border-warning/25 bg-[color-mix(in_srgb,var(--ui-warning-soft)_58%,var(--ui-surface))]',
  danger:
    'border-danger/25 bg-[color-mix(in_srgb,var(--ui-danger-soft)_58%,var(--ui-surface))]',
}

const iconClasses: Record<AlertVariant, string> = {
  info: 'text-accent',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
}

const iconMap: Record<AlertVariant, typeof Info> = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
}

const alertRole = computed(() =>
  props.variant === 'danger' ? 'alert' : 'status',
)
</script>
