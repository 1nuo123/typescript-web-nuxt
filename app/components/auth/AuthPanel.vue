<template>
  <section
    class="grid gap-6 rounded-2xl border border-line bg-surface p-6 shadow-pop sm:p-8"
    :aria-labelledby="titleId"
  >
    <div class="grid gap-2">
      <p
        v-if="eyebrow"
        class="m-0 inline-flex w-fit items-center rounded-full border border-line bg-surface-muted px-2.5 py-0.5 text-[0.7rem] font-semibold tracking-wider uppercase text-ink-muted"
      >
        {{ eyebrow }}
      </p>
      <h1
        :id="titleId"
        class="m-0 text-2xl font-bold tracking-tight text-ink sm:text-[1.65rem]"
      >
        {{ title }}
      </h1>
      <p v-if="description" class="m-0 text-sm leading-relaxed text-ink-muted">
        {{ description }}
      </p>
    </div>

    <slot />
  </section>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    titleId: string
    eyebrow?: string
    description?: string
  }>(),
  {
    eyebrow: '',
    description: '',
  },
)
</script>
