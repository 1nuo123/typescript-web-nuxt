<template>
  <BaseButton
    v-if="release?.download_url"
    variant="secondary"
    @click="internal ? (confirming = true) : download()"
  >
    <Download class="mr-2 size-4 shrink-0" aria-hidden="true" />
    {{ updateAvailable ? '下载助手更新' : '下载 Windows 助手' }}
    {{ release.version }}
  </BaseButton>
  <BaseButton v-else-if="failed" variant="secondary" @click="loadRelease">
    <RefreshCw class="mr-2 size-4" aria-hidden="true" />
    重试获取安装包
  </BaseButton>
  <span v-else-if="release" class="text-sm text-ink-muted">
    暂未发布安装包
  </span>
  <BaseButton v-else variant="secondary" loading>读取安装包</BaseButton>

  <BaseModal
    v-if="release && internal"
    :open="confirming"
    title="内部体验安装包"
    description="此包未完成正式代码签名和自动更新发布。请只从本页下载，并在安装前核对 SHA-256。"
    size="sm"
    @close="closeConfirmation"
  >
    <div class="grid min-w-0 gap-4 text-sm">
      <div class="grid min-w-0 gap-1.5">
        <span>Windows 助手 {{ release.version }} · SHA-256</span>
        <code class="select-all break-all rounded-md bg-canvas p-2 text-xs">
          {{ release.artifact_sha256 }}
        </code>
      </div>
      <label class="flex items-start gap-2">
        <input
          v-model="acknowledged"
          type="checkbox"
          class="mt-0.5 size-4 shrink-0 accent-primary"
          aria-label="已了解内部体验包风险"
        />
        我已了解这是内部体验包，并会使用自己的账号完成设备授权。
      </label>
      <BaseButton :disabled="!acknowledged" @click="download">
        <Download class="mr-2 size-4" aria-hidden="true" />
        下载安装包
      </BaseButton>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { Download, RefreshCw } from '@lucide/vue'
import type { CodexAgentReleaseDownloadDetail } from '~/types/codex-agent-release'
import { CodexHostStatus, type CodexHost } from '~/types/codex-host'

const props = defineProps<{ hosts: CodexHost[] }>()
const release = ref<CodexAgentReleaseDownloadDetail | null>(null)
const failed = ref(false)
const confirming = ref(false)
const acknowledged = ref(false)
const internal = computed(() => release.value?.distribution_mode === 'internal')
const updateAvailable = computed(() => {
  const version = release.value?.version
  if (!version) return false
  return props.hosts.some((host) => {
    const installed = host.agent_version
    return (
      host.status !== CodexHostStatus.Revoked &&
      !!installed &&
      /^\d+\.\d+\.\d+$/.test(installed) &&
      installed.localeCompare(version, 'en', { numeric: true }) < 0
    )
  })
})

const loadRelease = async () => {
  failed.value = false
  try {
    release.value = (await new CodexAgentReleaseClient().readCurrent()).detail
  } catch {
    failed.value = true
  }
}

const closeConfirmation = () => {
  confirming.value = false
  acknowledged.value = false
}

const download = () => {
  if (!release.value?.download_url || (internal.value && !acknowledged.value))
    return
  window.location.assign(release.value.download_url)
  closeConfirmation()
}

onMounted(loadRelease)
</script>
