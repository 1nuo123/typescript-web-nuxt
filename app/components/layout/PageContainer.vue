<template>
  <section
    class="grid"
    :class="[
      `page-container page-container--${density}`,
      density === 'compact' ? 'gap-3.5' : 'gap-6',
    ]"
  >
    <header
      v-if="title || eyebrow || description || $slots.actions"
      class="flex items-end justify-between gap-5 border-b border-line pb-5 max-md:grid max-md:items-start max-md:gap-3.5"
    >
      <div class="grid min-w-0 gap-1.5">
        <p
          v-if="eyebrow"
          class="m-0 inline-flex w-fit items-center rounded-full border border-line bg-surface-muted px-2.5 py-0.5 text-[0.6875rem] font-semibold tracking-wider uppercase text-ink-muted"
        >
          {{ eyebrow }}
        </p>
        <h1
          v-if="title"
          class="m-0 text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]"
        >
          {{ title }}
        </h1>
        <p
          v-if="description"
          class="m-0 max-w-3xl text-sm leading-relaxed text-ink-muted"
        >
          {{ description }}
        </p>
      </div>
      <div
        v-if="$slots.actions"
        class="flex shrink-0 flex-wrap items-center justify-end gap-2 max-md:justify-start"
      >
        <slot name="actions" />
      </div>
    </header>

    <div class="grid gap-5">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
type ContainerDensity = 'comfortable' | 'compact'

withDefaults(
  defineProps<{
    title?: string
    eyebrow?: string
    description?: string
    density?: ContainerDensity
  }>(),
  {
    title: '',
    eyebrow: '',
    description: '',
    density: 'comfortable',
  },
)
</script>
