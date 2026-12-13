<template>
  <section
    class="mx-auto grid w-[min(100%,34rem)] justify-items-center gap-3.5 rounded-2xl border border-line bg-surface px-6 py-10 text-center shadow-card sm:px-10 sm:py-12"
  >
    <p
      v-if="eyebrow"
      class="m-0 inline-flex items-center rounded-full border border-line bg-surface-muted px-3 py-1 text-[0.7rem] font-semibold tracking-wider uppercase text-ink-muted"
    >
      {{ eyebrow }}
    </p>
    <h1
      class="m-0 text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]"
    >
      {{ title }}
    </h1>
    <p
      v-if="description"
      class="m-0 max-w-md text-sm leading-relaxed text-ink-muted"
    >
      {{ description }}
    </p>
    <div
      v-if="$slots.default"
      class="flex flex-wrap items-center justify-center gap-2.5 pt-2"
    >
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    eyebrow?: string
    title: string
    description?: string
  }>(),
  {
    eyebrow: '',
    description: '',
  },
)
</script>
