<template>
  <component
    :is="tag"
    class="grid min-w-0 content-start gap-4 rounded-2xl border border-line bg-surface p-5 shadow-card"
    :class="spanClasses[span]"
  >
    <header
      v-if="title || description || $slots.headerActions"
      class="flex flex-wrap items-start justify-between gap-3"
    >
      <div class="grid min-w-0 gap-1">
        <h2
          v-if="title"
          class="m-0 text-[0.95rem] font-semibold tracking-tight text-ink"
        >
          {{ title }}
        </h2>
        <p
          v-if="description"
          class="m-0 text-[0.8125rem] leading-relaxed text-ink-muted"
        >
          {{ description }}
        </p>
      </div>
      <div
        v-if="$slots.headerActions"
        class="flex flex-wrap items-center gap-2"
      >
        <slot name="headerActions" />
      </div>
    </header>
    <slot />
  </component>
</template>

<script setup lang="ts">
type AdminCardSpan = 4 | 5 | 6 | 7 | 8 | 12
type AdminCardTag = 'section' | 'article' | 'div'

withDefaults(
  defineProps<{
    title?: string
    description?: string
    span?: AdminCardSpan
    tag?: AdminCardTag
  }>(),
  {
    title: '',
    description: '',
    span: 12,
    tag: 'section',
  },
)

const spanClasses: Record<AdminCardSpan, string> = {
  4: 'lg:col-span-4',
  5: 'lg:col-span-5',
  6: 'lg:col-span-6',
  7: 'lg:col-span-7',
  8: 'lg:col-span-8',
  12: 'lg:col-span-12',
}
</script>
