<template>
  <section class="codex-page mx-auto grid w-full min-w-0 grid-cols-1">
    <CodexMobilePageHeader title="验证电脑" />
    <div class="mx-auto grid w-full min-w-0 max-w-xl grid-cols-1 gap-5">
      <header
        class="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4"
      >
        <h1 class="m-0 text-xl font-semibold">验证电脑</h1>
        <NuxtLink
          :to="CODEX_SETTINGS_ROUTE"
          class="inline-flex items-center gap-1.5 text-sm text-ink-muted no-underline hover:text-ink"
        >
          <Settings2 class="size-4" aria-hidden="true" />
          电脑设置
        </NuxtLink>
      </header>
      <AppAlert
        v-if="flowError"
        variant="warning"
        title="连接尚未完成"
        :description="flowError"
      />

      <div v-if="targetHostId" class="grid gap-4" aria-live="polite">
        <div class="flex min-w-0 items-center gap-3">
          <Laptop class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
          <div class="min-w-0">
            <h2 class="m-0 truncate text-base font-semibold">
              {{
                targetHost?.display_name ||
                verification?.displayName ||
                '我的电脑'
              }}
            </h2>
            <p
              v-if="targetHost?.agent_version"
              class="mt-1 mb-0 text-sm text-ink-muted"
            >
              连接助手 {{ targetHost.agent_version }}
            </p>
          </div>
        </div>
        <BaseLoading
          v-if="busy"
          :label="
            targetHost?.status === CodexHostStatus.Online
              ? '已连接，正在同步项目'
              : '正在等待电脑上线'
          "
        />
        <div v-else class="flex flex-wrap gap-2">
          <BaseButton
            v-if="targetHost?.status !== CodexHostStatus.Revoked"
            @click="retryHost"
          >
            {{
              targetHost?.status === CodexHostStatus.Online
                ? '进入 Remote'
                : '继续连接'
            }}
          </BaseButton>
          <BaseButton v-else @click="continueConnection">重新连接</BaseButton>
        </div>
      </div>

      <div v-else-if="verification" class="grid min-w-0 gap-4">
        <div class="flex min-w-0 items-center gap-3">
          <Laptop class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
          <div class="min-w-0">
            <h2 class="m-0 truncate text-base font-semibold">
              {{ verification.displayName }}
            </h2>
            <p class="mt-1 mb-0 text-sm text-ink-muted">
              {{ verification.platform }}
            </p>
          </div>
        </div>
        <dl
          class="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 border-y border-line py-4 text-sm"
        >
          <dt class="text-ink-muted">用户代码</dt>
          <dd class="m-0 break-all text-right font-mono text-lg font-semibold">
            {{ verification.userCode }}
          </dd>
          <dt class="text-ink-muted">设备指纹</dt>
          <dd
            class="m-0 break-all text-right font-mono text-xs leading-relaxed"
          >
            {{ verification.fingerprint }}
          </dd>
        </dl>
        <div
          v-if="verification.state === DeviceAuthorizationState.PendingUser"
          class="flex flex-wrap justify-end gap-2"
        >
          <BaseButton variant="ghost" :disabled="busy" @click="useCode">
            更换代码
          </BaseButton>
          <BaseButton
            variant="secondary"
            :disabled="busy"
            @click="decide(DeviceAuthorizationDecision.Deny)"
          >
            拒绝
          </BaseButton>
          <BaseButton
            :disabled="busy"
            @click="decide(DeviceAuthorizationDecision.Approve)"
          >
            <Check class="mr-2 size-4" aria-hidden="true" />
            批准
          </BaseButton>
        </div>
        <BaseLoading v-else-if="busy" label="正在确认授权状态" />
        <BaseButton
          v-else-if="
            verification.state === DeviceAuthorizationState.Approving ||
            verification.state === DeviceAuthorizationState.Approved
          "
          @click="readAuthorization"
        >
          继续连接
        </BaseButton>
        <template v-else>
          <p class="m-0 text-sm text-ink-muted" role="status">
            {{ resultLabel }}
          </p>
          <div class="flex flex-wrap gap-2">
            <BaseButton @click="continueConnection">重新连接</BaseButton>
            <BaseButton variant="secondary" @click="useCode"
              >使用其他代码</BaseButton
            >
          </div>
        </template>
      </div>

      <form
        v-else-if="showManualFallback"
        class="grid min-w-0 gap-4"
        @submit.prevent="readAuthorization"
      >
        <BaseInput
          v-model="userCode"
          label="用户代码"
          placeholder="ABCD-EFGH"
          autocomplete="one-time-code"
          :disabled="busy"
        />
        <BaseButton type="submit" :loading="busy" :disabled="!validCode">
          读取电脑
          <ArrowRight class="ml-2 size-4" aria-hidden="true" />
        </BaseButton>
        <div
          v-if="fallbackVerificationUrl"
          class="grid justify-items-center gap-2"
        >
          <QrcodeVue
            :value="fallbackVerificationUrl"
            :size="160"
            level="M"
            render-as="svg"
            :margin="4"
          />
          <p class="m-0 text-center text-xs text-ink-muted">跨设备验证二维码</p>
        </div>
      </form>

      <BaseLoading
        v-else-if="busy"
        :label="launching ? '正在打开连接助手' : '正在等待本机助手'"
      />

      <div
        v-if="(!verification && !targetHostId) || (targetHostId && !busy)"
        class="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <BaseButton
          v-if="!targetHostId"
          variant="secondary"
          :disabled="launching || devicesStore.loading"
          @click="continueConnection"
        >
          <Laptop class="mr-2 size-4" aria-hidden="true" />
          {{ showManualFallback ? '打开连接助手' : '重新打开助手' }}
        </BaseButton>
        <CodexAgentDownload
          :hosts="targetHost ? [targetHost] : devicesStore.hosts"
        />
        <BaseButton
          v-if="!showManualFallback && !targetHostId"
          variant="ghost"
          @click="useCode"
        >
          使用用户代码
        </BaseButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowRight, Check, Laptop, Settings2 } from '@lucide/vue'
import QrcodeVue from 'qrcode.vue'
import { AuthScope } from '~/types/auth'
import { RuntimeFeatureFlag } from '~/types/app'
import {
  DeviceAuthorizationDecision,
  DeviceAuthorizationState,
} from '~/types/codex-device'
import { CodexHostStatus } from '~/types/codex-host'
import { CODEX_SETTINGS_ROUTE, LOGIN_ROUTE } from '~/types/routes'

definePageMeta({
  layout: 'codex',
  requiresAuth: true,
  redirectTo: LOGIN_ROUTE,
  requiredScopes: [AuthScope.CodexHostManage],
  requiredRuntimeFlag: RuntimeFeatureFlag.Codex,
  title: '验证电脑',
})

const {
  devicesStore,
  verification,
  userCode,
  validCode,
  showManualFallback,
  flowError,
  busy,
  launching,
  fallbackVerificationUrl,
  targetHostId,
  targetHost,
  readAuthorization,
  decide,
  continueConnection,
  useCode,
  retryHost,
} = useCodexEnrollment()

const resultLabel = computed(() => {
  switch (verification.value?.state) {
    case DeviceAuthorizationState.Denied:
      return '已拒绝这台电脑'
    case DeviceAuthorizationState.Expired:
      return '授权已过期'
    case DeviceAuthorizationState.Cancelled:
      return '授权已取消'
    case DeviceAuthorizationState.Consumed:
      return '授权代码已使用'
    default:
      return '授权状态已更新'
  }
})
</script>
