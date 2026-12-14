<template>
  <div ref="menuRoot" class="relative">
    <button
      class="home-user-menu__trigger inline-flex min-h-9.5 min-w-0 items-center gap-2 rounded-xl border border-line bg-surface/90 px-2.5 py-1 text-ink backdrop-blur-md transition-[border-color,background-color,box-shadow] hover:border-line-strong hover:bg-surface-muted/75 hover:shadow-card max-md:px-2"
      type="button"
      :aria-expanded="open"
      aria-haspopup="menu"
      title="当前用户"
      @click="toggleMenu"
    >
      <span
        class="inline-flex size-6.5 flex-none items-center justify-center rounded-lg bg-primary text-[0.6875rem] font-bold tracking-tight text-canvas"
        aria-hidden="true"
      >
        {{ userInitials }}
      </span>
      <span
        class="max-w-28 truncate text-[0.8125rem] font-semibold leading-tight text-ink max-sm:hidden"
      >
        {{ username }}
      </span>
      <ChevronDown
        class="size-3.5 flex-none text-ink-muted transition-transform duration-200"
        :class="{ 'rotate-180': open }"
        aria-hidden="true"
      />
    </button>

    <Transition
      enter-active-class="transition-[opacity,transform] duration-150"
      leave-active-class="transition-[opacity,transform] duration-150"
      enter-from-class="opacity-0 -translate-y-1 scale-[0.98]"
      leave-to-class="opacity-0 -translate-y-1 scale-[0.98]"
    >
      <div
        v-if="open"
        class="absolute top-[calc(100%+0.5rem)] right-0 z-50 grid w-[min(13.5rem,calc(100vw-2rem))] gap-1 rounded-xl border border-line bg-elevated/95 p-1.5 shadow-pop backdrop-blur-xl"
        role="menu"
      >
        <button
          class="inline-flex min-h-9 w-full items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 text-[0.8125rem] font-medium text-ink transition-colors enabled:hover:bg-surface-muted"
          type="button"
          role="menuitem"
          title="个人中心"
          @click="emitAccount"
        >
          <CircleUserRound
            class="size-4 flex-none text-ink-muted"
            aria-hidden="true"
          />
          <span>个人中心</span>
        </button>

        <div class="my-0.5 border-t border-line" />

        <button
          class="inline-flex min-h-9 w-full items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 text-[0.8125rem] font-medium text-danger transition-colors enabled:hover:bg-danger-soft/75"
          type="button"
          role="menuitem"
          :disabled="logoutPending"
          title="退出登录"
          @click="emitLogout"
        >
          <LogOut class="size-4 flex-none" aria-hidden="true" />
          <span>{{ logoutPending ? '退出中...' : '退出登录' }}</span>
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown, CircleUserRound, LogOut } from '@lucide/vue'

const props = withDefaults(
  defineProps<{
    username: string
    logoutPending?: boolean
  }>(),
  {
    logoutPending: false,
  },
)

const emit = defineEmits<{
  account: []
  logout: []
}>()

const open = ref(false)
const menuRoot = ref<HTMLElement | null>(null)

const userInitials = computed(() => {
  const trimmedUsername = props.username.trim()

  if (!trimmedUsername) {
    return 'ME'
  }

  return trimmedUsername.slice(0, 2).toUpperCase()
})

const closeMenu = () => {
  open.value = false
}

const toggleMenu = () => {
  open.value = !open.value
}

const emitAccount = () => {
  closeMenu()
  emit('account')
}

const emitLogout = () => {
  closeMenu()
  emit('logout')
}

const handlePointerDown = (event: PointerEvent) => {
  if (menuRoot.value?.contains(event.target as Node)) {
    return
  }

  closeMenu()
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    closeMenu()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handlePointerDown)
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handlePointerDown)
  window.removeEventListener('keydown', handleKeydown)
})
</script>
