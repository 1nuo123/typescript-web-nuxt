<template>
  <div class="portal-ambient min-h-screen bg-canvas text-ink">
    <slot />
  </div>
</template>

<script setup lang="ts">
const authStore = useAuthStore()

await authStore.initSession()
</script>
