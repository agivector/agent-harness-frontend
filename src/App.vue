<!--
作者：AGI|林溪
时间：2026-12-09
描述：应用组合根，负责三栏布局和组件协作，不承载底层协议细节。
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import ChatWorkspace from './components/ChatWorkspace.vue'
import InspectorPanel from './components/InspectorPanel.vue'
import ModelDialog from './components/ModelDialog.vue'
import PluginEditor from './components/PluginEditor.vue'
import SessionSidebar from './components/SessionSidebar.vue'
import SessionRenameDialog from './components/SessionRenameDialog.vue'
import { useAgent } from './composables/useAgent'
import type { InspectorTab, ModelConfigInput, SessionMeta } from './types'

const agent = useAgent()
const modelDialogOpen = ref(false)
const pluginEditorOpen = ref(false)
const inspectorOpen = ref(false)
const inspectorTab = ref<InspectorTab>('trace')
const inspectorWidth = ref(360)
let resizeStart: { pointer: number; width: number } | null = null
const sessionBusy = ref(false)
const renamingSession = ref<SessionMeta | null>(null)
const renameError = ref('')
const modelDialog = ref<InstanceType<typeof ModelDialog> | null>(null)

onMounted(agent.initialize)

// 保存拖拽起点，并捕获指针以便光标离开分隔线后继续调整。
function startResize(event: PointerEvent): void {
  if (event.button !== 0) return
  resizeStart = { pointer: event.clientX, width: inspectorWidth.value }
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
}

// 保留足够的对话区域，并限制桌面观测栏的最大宽度。
function setInspectorWidth(width: number): void {
  const maximum = Math.min(540, window.innerWidth - 670)
  inspectorWidth.value = Math.min(Math.max(width, 310), maximum)
}

function moveResize(event: PointerEvent): void {
  if (resizeStart) setInspectorWidth(resizeStart.width + resizeStart.pointer - event.clientX)
}

function endResize(): void {
  resizeStart = null
}

// 在对话外的独立窗口配置插件，保留输入草稿。
function openMcp(): void {
  pluginEditorOpen.value = true
}

// 更新插件目录并激活刚保存的插件。
async function enablePlugin(id: string): Promise<void> {
  await run(async () => {
    await agent.refreshPlugins()
    agent.selectPlugins([id, ...agent.pluginIds.value.filter((item) => item !== id)])
    pluginEditorOpen.value = false
  })
}

// 执行页面操作并将失败信息交给对话区展示。
async function run(action: () => Promise<void>): Promise<void> {
  agent.clearError()
  try {
    await action()
  } catch (reason) {
    agent.error.value = reason instanceof Error ? reason.message : '操作失败。'
  }
}

// 会话切换及修改串行执行，避免流式消息写入另一会话。
async function runSessionAction(action: () => Promise<void>): Promise<void> {
  if (sessionBusy.value || agent.loading.value) return
  sessionBusy.value = true
  try {
    await run(action)
  } finally {
    sessionBusy.value = false
  }
}

async function testModel(config: ModelConfigInput, profileId?: string): Promise<void> {
  try {
    const result = await agent.testModel(config, profileId)
    const status = result.mode === 'mock'
      ? (result.ok ? '本地 Mock 可用' : '本地 Mock 测试失败')
      : (result.ok ? '模型服务连接成功' : '模型服务连接失败')
    modelDialog.value?.showTestResult(`${status}：${result.reply}`)
  } catch (reason) {
    modelDialog.value?.showTestResult(`连接失败：${reason instanceof Error ? reason.message : '未知错误'}`)
  }
}

async function saveModel(config: ModelConfigInput): Promise<void> {
  await run(async () => {
    await agent.updateModel(config)
    modelDialogOpen.value = false
  })
}

async function saveModelProfile(name: string, config: ModelConfigInput, use: boolean, id?: string): Promise<void> {
  await run(() => agent.saveModelProfile(name, config, use, id))
}

async function deleteSession(sessionId: string): Promise<void> {
  if (!window.confirm('确认删除这个会话吗？此操作会删除该会话的历史记录。')) return
  await runSessionAction(() => agent.deleteSession(sessionId))
}

// 侧栏和窄屏标题栏共用同一个重命名对话框。
function openRenameDialog(sessionId: string): void {
  renamingSession.value = agent.sessions.value.find((item) => item.id === sessionId) ?? null
  renameError.value = ''
}

// 保存成功后关闭窗口，保存失败时让用户继续修改原草稿。
async function renameSession(title: string): Promise<void> {
  const session = renamingSession.value
  if (!session || sessionBusy.value || !title) return
  renameError.value = ''
  await runSessionAction(async () => {
    try {
      await agent.renameSession(session.id, title)
      renamingSession.value = null
    } catch (reason) {
      renameError.value = reason instanceof Error ? reason.message : '保存失败，请重试。'
    }
  })
}

async function resetSession(): Promise<void> {
  if (!window.confirm('确认清空当前会话吗？历史、记忆、待办和信任授权都会被重置。')) return
  await runSessionAction(agent.resetSession)
}
</script>

<template>
  <a class="skip-link" href="#main-chat">跳到主对话区</a>
  <div class="app-shell" :class="{ 'inspector-open': inspectorOpen }" :style="{ '--inspector-width': `${inspectorWidth}px` }" @keydown.esc="inspectorOpen = false">
    <SessionSidebar
      :sessions="agent.sessions.value"
      :active-id="agent.activeSessionId.value"
      :loading="agent.loading.value || sessionBusy"
      :busy-ids="agent.busySessionIds.value"
      @select="runSessionAction(() => agent.selectSession($event))"
      @create="runSessionAction(agent.createSession)"
      @delete="deleteSession"
      @rename="openRenameDialog"
      @reset="resetSession"
      @clear="runSessionAction(agent.clearSessions)"
      @open-model="modelDialogOpen = true"
    />

    <div id="main-chat" class="main-column">
      <ChatWorkspace
        :session-id="agent.activeSessionId.value"
        :title="agent.activeSession.value?.title || '新对话'"
        :model-name="agent.modelState.value?.mock ? 'mock' : agent.modelState.value?.model || agent.state.value.modelName"
        :messages="agent.messages.value"
        :streaming="agent.streaming.value"
        :using-json-chat="agent.usingJsonChat.value"
        :available="!!agent.activeSessionId.value && !sessionBusy"
        :inspector-open="inspectorOpen"
        :approval="agent.pendingApproval.value"
        :error="agent.error.value || agent.streamError.value"
        :plugin-retry-message="agent.pluginRetry.value?.message"
        :recoverable-input="agent.recoverableInput.value"
        :recovery-session-id="agent.recoverySessionId.value"
        :plugins="agent.plugins.value"
        :plugin-ids="agent.pluginIds.value"
        :plugin-status="agent.pluginStatus.value"
        :reasoning-effort="agent.modelState.value?.reasoningEffort ?? ''"
        @select-plugins="agent.selectPlugins"
        @retry-plugins="agent.retryPlugins"
        @retry-without-plugin="agent.retryWithoutPlugin"
        @reasoning="run(() => agent.updateModel({ reasoningEffort: $event }))"
        @send="agent.sendMessage"
        @stop="agent.stopGeneration"
        @approve="(allow, trust) => run(() => agent.resolveApproval(allow, trust))"
        @reset="resetSession"
        @toggle-inspector="inspectorOpen = !inspectorOpen"
        @open-mcp="openMcp"
      />
    </div>

    <button v-if="inspectorOpen" class="drawer-scrim" type="button" aria-label="关闭观测面板" @click="inspectorOpen = false"></button>

    <div class="inspector-resizer" role="separator" tabindex="0" aria-label="调整观测栏宽度" aria-orientation="vertical"
      :aria-valuenow="inspectorWidth" :aria-valuemin="310" :aria-valuemax="540"
      @pointerdown="startResize" @pointermove="moveResize" @lostpointercapture="endResize"
      @keydown.left.prevent="setInspectorWidth(inspectorWidth + 20)" @keydown.right.prevent="setInspectorWidth(inspectorWidth - 20)"
    ></div>

    <InspectorPanel
      :session-id="agent.activeSessionId.value"
      :streaming="agent.streaming.value"
      :state="agent.state.value"
      :live-trace="agent.liveTrace.value"
      :live-tools="agent.liveTools.value"
      :active-tab="inspectorTab"
      :tools-disabled="agent.loading.value || agent.streaming.value || sessionBusy"
      @tab-change="inspectorTab = $event"
      @tool-permission="(tool, deny) => run(() => agent.setToolDenied(tool, deny))"
      @close="inspectorOpen = false"
    />
  </div>

  <SessionRenameDialog v-if="renamingSession" :title="renamingSession.title" :saving="sessionBusy" :error="renameError"
    @save="renameSession" @close="renamingSession = null" />
  <PluginEditor v-if="pluginEditorOpen" :requires-token="agent.requiresPluginToken.value"
    @close="pluginEditorOpen = false" @updated="run(agent.refreshPlugins)" @select="enablePlugin" />
  <ModelDialog
    ref="modelDialog"
    :open="modelDialogOpen"
    :model-state="agent.modelState.value"
    @close="modelDialogOpen = false"
    @save="saveModel"
    @test="testModel"
    @save-profile="saveModelProfile"
    @activate-profile="run(() => agent.activateModelProfile($event))"
    @delete-profile="run(() => agent.deleteModelProfile($event))"
  />
</template>

