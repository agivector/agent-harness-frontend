<!--
作者：AGI|林溪
时间：2026-12-09
描述：对话主工作区，展示消息、审批卡片和流式输入状态。
-->
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { ApprovalEvent, ChatMessage, PluginSummary } from '../types'
import { apiClient } from '../services/api'
import ApprovalCard from './ApprovalCard.vue'
import HtmlArtifactCard from './HtmlArtifactCard.vue'
import MessageActivity from './MessageActivity.vue'
import MessageMarkdown from './MessageMarkdown.vue'
import PluginPicker from './PluginPicker.vue'

const props = defineProps<{
  sessionId: string
  title: string
  modelName: string
  messages: ChatMessage[]
  streaming: boolean
  usingJsonChat: boolean
  available: boolean
  inspectorOpen: boolean
  approval: ApprovalEvent | null
  error: string
  pluginRetryMessage?: string
  recoverableInput: string
  recoverySessionId?: string
  plugins: PluginSummary[]
  pluginIds: string[]
  pluginStatus: 'loading' | 'ready' | 'failed'
  reasoningEffort: string
}>()

const emit = defineEmits<{
  send: [message: string, recoverySessionId?: string]
  approve: [allow: boolean, trust: boolean]
  reset: []
  toggleInspector: []
  openMcp: []
  selectPlugins: [ids: string[]]
  retryPlugins: []
  retryWithoutPlugin: []
  reasoning: [value: string]
  stop: []
}>()

const draft = ref('')
let draftRecoverySessionId: string | undefined
watch(draft, (value) => {
  if (!value) draftRecoverySessionId = undefined
}, { flush: 'sync' })
const messageInput = ref<HTMLTextAreaElement | null>(null)
const canRestoreInput = computed(() => !props.streaming && props.available && !!props.recoverableInput)
const messageList = ref<HTMLElement | null>(null)
const composerTools = ref<HTMLElement | null>(null)
const openMenu = ref<'plugins' | 'reasoning' | null>(null)
const reasoningOptions = [
  { value: '', label: '默认' },
  { value: 'minimal', label: '极简' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
]
const reasoningLabel = computed(() => reasoningOptions.find(({ value }) => value === props.reasoningEffort)?.label ?? props.reasoningEffort)

// 工具栏只展开一个浮层，切换入口时收起上一个。
function toggleMenu(menu: NonNullable<typeof openMenu.value>): void {
  openMenu.value = openMenu.value === menu ? null : menu
}

// 收起浮层时可将键盘焦点还给对应的入口。
function closeMenu(restoreFocus = false): void {
  if (restoreFocus) composerTools.value?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus()
  openMenu.value = null
}

// 点击或将键盘焦点移出工具栏时收起浮层。
function dismissOutside(target: EventTarget | null): void {
  if (openMenu.value && target instanceof Node && !composerTools.value?.contains(target)) closeMenu()
}

// 通过既有模型配置流程保存推理强度。
function selectReasoning(value: string): void {
  closeMenu(true)
  if (value !== props.reasoningEffort) emit('reasoning', value)
}

// 扫描指针事件以覆盖对话正文等不可聚焦区域。
function onOutsidePointer(event: PointerEvent): void {
  dismissOutside(event.target)
}

// 优先关闭输入区的浮层，避免 Esc 同时关闭观测面板。
function onToolbarEscape(event: KeyboardEvent): void {
  if (!openMenu.value) return
  event.stopPropagation()
  closeMenu(true)
}

// 从会话插件列表进入管理窗口时保留输入草稿。
function managePlugins(): void {
  closeMenu(true)
  emit('openMcp')
}

onMounted(() => document.addEventListener('pointerdown', onOutsidePointer))
onUnmounted(() => document.removeEventListener('pointerdown', onOutsidePointer))
watch(() => props.streaming || !props.available, (disabled) => {
  if (disabled) closeMenu()
})

// 回车发送、Shift+回车换行，符合常见聊天工具习惯。
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault()
    submit()
  }
}

// 将原输入填回空白草稿，保留用户已经开始编辑的内容。
async function restoreInput(): Promise<void> {
  if (!canRestoreInput.value || draft.value.trim()) return
  draft.value = props.recoverableInput
  draftRecoverySessionId = props.recoverySessionId
  await nextTick()
  messageInput.value?.focus()
}

// 将有效草稿交给对话流程，并清空输入框。
function submit(): void {
  const message = draft.value.trim()
  if (!message || props.streaming || !props.available) return
  emit('send', message, draftRecoverySessionId)
  draft.value = ''
}

// 将毫秒转换为适合消息栏显示的耗时。
function formatDuration(milliseconds: number): string {
  return milliseconds < 1000 ? `${milliseconds} ms` : `${(milliseconds / 1000).toFixed(1)} s`
}

// 把审批组件的两个参数原样转交给页面应用服务。
function decideApproval(allow: boolean, trust: boolean): void {
  emit('approve', allow, trust)
}

watch(
  () => {
    const lastMessage = props.messages[props.messages.length - 1]
    return [lastMessage?.id, lastMessage?.content, props.approval?.requestId]
  },
  async ([messageId, , approvalId], [previousId]) => {
    const list = messageList.value
    if (!list) return
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight <= 120
    if (!nearBottom && messageId === previousId && !approvalId) return
    await nextTick()
    list.scrollTop = list.scrollHeight
  },
)
</script>

<template>
  <main class="chat-workspace" :class="{ 'is-empty': !messages.length }">
    <header class="workspace-header">
      <div class="workspace-title">
        <h1>{{ title || '新对话' }}</h1>
      </div>
      <div class="header-actions">
        <button type="button" class="secondary-button compact inspector-toggle" :aria-expanded="inspectorOpen" @click="emit('toggleInspector')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM14 5v14M7 9h4m-4 4h4" /></svg>
          观测
        </button>
        <button type="button" class="secondary-button compact desktop-reset" :disabled="!available || streaming" @click="emit('reset')">清空会话</button>
      </div>
    </header>

    <div ref="messageList" class="message-list" aria-live="polite">
      <section v-if="!messages.length" class="empty-chat">
        <h2>今天想做什么？</h2>
      </section>

      <article v-for="message in messages" :key="message.id" class="message" :class="message.role">
        <div class="message-body">
          <div class="message-label" :class="{ 'sr-only': message.role === 'user' }">
            <strong>{{ message.role === 'user' ? '你' : 'Agent' }}</strong>
            <span v-if="message.model">{{ message.model }}</span>
            <span v-if="message.durationMs != null">{{ formatDuration(message.durationMs) }}</span>
            <span v-if="message.usageTokens != null">{{ message.usageTokens.toLocaleString('zh-CN') }} Token</span>
            <span v-if="message.status === 'stopped'" role="status">已停止</span>
            <span v-if="message.status === 'failed'">生成中断</span>
          </div>
          <MessageActivity v-if="message.trace?.length" :trace="message.trace"
            :streaming="streaming && message === messages[messages.length - 1]" />
          <ApprovalCard v-if="approval && message === messages[messages.length - 1]"
            :approval="approval" @decide="decideApproval" />
          <MessageMarkdown
            v-if="message.role === 'assistant' && message.content && (!streaming || message !== messages[messages.length - 1])"
            :content="message.content"
          />
          <p v-else-if="message.content">{{ message.content }}</p>
          <div v-else-if="streaming && message === messages[messages.length - 1]" class="typing" aria-label="Agent 正在思考">
            <span></span><span></span><span></span>
          </div>
          <HtmlArtifactCard v-for="artifact in message.artifacts" :key="artifact.id"
            :path="artifact.path" :url="apiClient.htmlPreviewUrl(sessionId, artifact.id)" />
        </div>
      </article>

    </div>

    <div v-if="pluginRetryMessage || error || canRestoreInput" class="error-banner">
      <span v-if="pluginRetryMessage || error" role="alert">{{ pluginRetryMessage || error }}</span>
      <span v-else-if="recoverySessionId" role="status">原会话已失效，可在当前会话编辑原消息后发送。</span>
      <span v-else role="status">本轮生成已停止，已保留原输入。</span>
      <div v-if="pluginRetryMessage || canRestoreInput" class="recovery-actions">
        <button v-if="canRestoreInput" class="text-button" type="button" :disabled="!!draft.trim()"
          @click="restoreInput">编辑原消息</button>
        <button v-if="pluginRetryMessage" class="secondary-button compact" type="button"
          :disabled="streaming || !available" @click="emit('retryWithoutPlugin')">移除插件并重试</button>
      </div>
    </div>

    <form class="composer" @submit.prevent="submit">
      <label class="sr-only" for="agent-message">输入发送给 Agent 的消息</label>
      <textarea
        id="agent-message"
        ref="messageInput"
        v-model="draft"
        rows="1"
        maxlength="4000"
        placeholder="输入消息…"
        :disabled="!available"
        @keydown="onKeydown"
      ></textarea>
      <div v-if="pluginIds.length" class="selected-plugins" aria-label="已选插件">
        <button v-for="plugin in plugins.filter((item) => pluginIds.includes(item.id))" :key="plugin.id"
          type="button" :disabled="streaming" :aria-label="`移除插件 ${plugin.label}`"
          @click="emit('selectPlugins', pluginIds.filter((id) => id !== plugin.id))">{{ plugin.label }} <span aria-hidden="true">×</span></button>
      </div>
      <div ref="composerTools" class="composer-tools" @focusout="dismissOutside($event.relatedTarget)" @keydown.esc="onToolbarEscape">
        <PluginPicker :plugins="plugins" :selected="pluginIds" :status="pluginStatus" :open="openMenu === 'plugins'"
          :disabled="streaming || !available" @toggle="toggleMenu('plugins')" @change="emit('selectPlugins', $event)"
          @retry="emit('retryPlugins')" @manage="managePlugins" />
        <div class="model-picker">
          <button class="composer-pill model-pill" type="button" :aria-expanded="openMenu === 'reasoning'"
            aria-controls="reasoning-options" :aria-label="`${modelName}，推理强度 ${reasoningLabel}`" :title="`${modelName} · 推理${reasoningLabel}`"
            :disabled="streaming || !available" @click="toggleMenu('reasoning')">
            <span class="composer-model-name">{{ modelName }}</span>
            <span class="composer-reasoning">{{ reasoningLabel }}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
          </button>
          <div v-show="openMenu === 'reasoning'" id="reasoning-options" class="composer-popover reasoning-popover" role="group" aria-label="推理强度">
            <p class="popover-label">推理强度</p>
            <button v-for="option in reasoningOptions" :key="option.value" type="button" class="reasoning-option"
              :aria-pressed="option.value === reasoningEffort" @click="selectReasoning(option.value)">
              {{ option.label }}
              <svg v-if="option.value === reasoningEffort" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
            </button>
          </div>
        </div>
        <span v-if="usingJsonChat" class="json-chat-status" role="status">等待回复</span>
        <button v-else-if="streaming" class="send-button" type="button" title="停止生成" aria-label="停止生成" @click="emit('stop')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="8" height="8" rx="1" fill="currentColor" /></svg>
        </button>
        <button v-else class="send-button" type="submit" :disabled="!available || !draft.trim()" title="发送消息" aria-label="发送消息">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg>
        </button>
      </div>
    </form>
    <div v-if="!messages.length" class="example-actions">
      <button type="button" class="secondary-button" :disabled="!available" @click="emit('send', '请计算 128 * 36')">试用计算工具</button>
    </div>
  </main>
</template>

