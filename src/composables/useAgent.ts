/**
 * 作者：AGI|林溪
 * 时间：2026-12-09
 * 描述：页面应用服务，统一编排会话、流式对话、审批、模型和 MCP 状态。
 */

import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { apiClient, PluginUnavailableError } from '../services/api'
import type {
  AgentState,
  ApprovalEvent,
  ChatMessage,
  ModelConfigInput,
  ModelState,
  ModelTestResult,
  PluginSummary,
  SessionMeta,
  ToolEvent,
  TraceEvent,
} from '../types'

const pendingTurnPrefix = 'harness:pending-turn:'

type PendingTurn = {
  content: string
  historySize: number
  recoverySessionId?: string
  assistant: ChatMessage
  error: string
}

const emptyState = (): AgentState => ({
  historySize: 0,
  memory: {},
  todos: [],
  tools: [],
  toolCards: [],
  guards: {},
  skills: [],
  trace: [],
  context: null,
  ctxTimeline: [],
  lastCompact: null,
  compactCfg: { threshold: 16, keepRecent: 6 },
  modelName: 'mock',
  mcp: { connected: false, server: '', tools: [] },
  trustAllTools: false,
})

/**
 * 页面状态 Facade。
 *
 * App.vue 只负责布局；所有跨组件业务动作都从这里进入，便于小白顺着一个入口阅读。
 */
export function useAgent() {
  const sessions = ref<SessionMeta[]>([])
  const activeSessionId = ref('')
  const unavailableTurn = ref<{ sessionId: string; content: string } | null>(null)
  const modelState = ref<ModelState | null>(null)
  const plugins = ref<PluginSummary[]>([])
  const requiresPluginToken = ref(false)
  const pluginStatus = ref<'loading' | 'ready' | 'failed'>('loading')
  const loading = ref(true)
  const error = ref('')
  let messageSequence = 0

  // 每个会话拥有独立的历史、流式任务和选中的插件。
  function createView() {
    return {
      messages: [] as ChatMessage[], state: emptyState(), liveTrace: [] as TraceEvent[],
      liveTools: [] as ToolEvent[], approval: null as ApprovalEvent | null,
      controller: null as AbortController | null, streaming: false, usingJsonChat: false,
      pluginIds: [] as string[], error: '', pendingTurn: null as PendingTurn | null,
      pluginRetry: null as { pluginId: string; content: string; message: string } | null,
    }
  }
  const views = reactive(new Map<string, ReturnType<typeof createView>>())
  const emptyView = createView()
  const view = computed(() => views.get(activeSessionId.value) ?? emptyView)
  const messages = computed(() => view.value.messages)
  const state = computed(() => view.value.state)
  const liveTrace = computed(() => view.value.liveTrace)
  const liveTools = computed(() => view.value.liveTools)
  const pendingApproval = computed(() => view.value.approval)
  const streaming = computed(() => view.value.streaming)
  const usingJsonChat = computed(() => view.value.usingJsonChat)
  const pluginIds = computed(() => view.value.pluginIds)
  const busySessionIds = computed(() => [...views].filter(([, current]) => current.streaming).map(([id]) => id))
  const activeSession = computed(() => sessions.value.find((item) => item.id === activeSessionId.value))

  // 刷新页面前保存已经收到的内容和工具轨迹。
  function savePendingTurns(): void {
    for (const [id, current] of views) {
      if (current.pendingTurn) storePendingTurn(id, current.pendingTurn)
    }
  }
  onMounted(() => window.addEventListener('pagehide', savePendingTurns))
  onUnmounted(() => window.removeEventListener('pagehide', savePendingTurns))

  // 仅在已确认写入对话后删除旧会话的恢复记录。
  function clearUnavailableTurn(sessionId?: string): void {
    if (!sessionId || sessions.value.some((session) => session.id === sessionId)) return
    storePendingTurn(sessionId, null)
    unavailableTurn.value = findUnavailableTurn(sessions.value)
  }

  // 更新插件菜单并移除各会话中已经删除的选项。
  async function refreshPlugins(): Promise<void> {
    pluginStatus.value = 'loading'
    try {
      const result = await apiClient.listPlugins()
      plugins.value = result.plugins
      requiresPluginToken.value = result.requiresToken
      const valid = new Set(result.plugins.map((item) => item.id))
      for (const [sessionId, current] of views) {
        const selected = current.pluginIds.filter((id) => valid.has(id))
        if (selected.length !== current.pluginIds.length) {
          current.pluginIds = selected
          savePluginSelection(sessionId, selected)
        }
      }
      pluginStatus.value = 'ready'
    } catch (reason) {
      pluginStatus.value = 'failed'
      throw reason
    }
  }

  // 从插件菜单重试时，将失败提示留在菜单内。
  async function retryPlugins(): Promise<void> {
    try {
      await refreshPlugins()
    } catch {
      // refreshPlugins 已更新提示状态。
    }
  }

  // 将选择应用到当前会话，后端每轮独立校验。
  function selectPlugins(ids: string[]): void {
    if (!activeSessionId.value || view.value.streaming) return
    view.value.pluginIds = ids.slice(0, 6)
    savePluginSelection(activeSessionId.value, view.value.pluginIds)
  }

  // 初始化页面，默认打开后端返回的第一个会话。
  async function initialize(): Promise<void> {
    loading.value = true
    error.value = ''
    void retryPlugins()
    void apiClient.getModel().then((model) => {
      modelState.value ??= model
    }).catch(() => {
      // 聊天由后端读取当前模型，页面会在收到首轮数据后显示模型名。
    })
    try {
      sessions.value = await apiClient.listSessions()
      unavailableTurn.value = findUnavailableTurn(sessions.value)
      if (sessions.value[0]) await selectSession(sessions.value[0].id)
    } catch (reason) {
      error.value = toMessage(reason)
    } finally {
      loading.value = false
    }
  }

  // 切换会话时同时恢复消息历史和观测状态，避免两个区域显示不同会话。
  async function selectSession(sessionId: string, previousSelection?: string[]): Promise<void> {
    if (!views.has(sessionId)) {
      const [history, latestState] = await Promise.all([
        apiClient.getHistory(sessionId),
        apiClient.getState(sessionId),
      ])
      const saved = previousSelection ?? loadPluginSelection(sessionId)
      const pluginIds = pluginStatus.value === 'ready'
        ? saved.filter((id) => plugins.value.some((plugin) => plugin.id === id))
        : saved
      if (pluginIds.length !== saved.length) savePluginSelection(sessionId, pluginIds)
      const current = { ...createView(), messages: history, state: latestState, pluginIds }
      const pending = readPendingTurn(sessionId)
      if (pending) {
        const user = history[pending.historySize]
        const answer = history[pending.historySize + 1]
        if (user?.role === 'user' && user.content === pending.content && answer?.role === 'assistant') {
          storePendingTurn(sessionId, null)
          clearUnavailableTurn(pending.recoverySessionId)
        } else {
          pending.assistant.status ??= 'failed'
          current.messages.push(
            { id: `${pending.assistant.id}_input`, role: 'user', content: pending.content },
            pending.assistant,
          )
          current.pendingTurn = pending
          current.error = pending.error
        }
      }
      views.set(sessionId, current)
    }
    activeSessionId.value = sessionId
    error.value = ''
  }

  // 创建会话后立即切换过去，让用户可以直接输入。
  async function createSession(): Promise<void> {
    const created = await apiClient.createSession()
    sessions.value = [created, ...sessions.value]
    await selectSession(created.id)
  }

  // 只替换目标会话的标题，保留列表顺序和执行中的消息状态。
  async function renameSession(sessionId: string, title: string): Promise<void> {
    const updated = await apiClient.renameSession(sessionId, title)
    sessions.value = sessions.value.map((item) => item.id === updated.id ? { ...item, title: updated.title } : item)
  }

  // 删除指定会话。后端会保证至少保留一个会话。
  async function deleteSession(sessionId: string): Promise<void> {
    if (views.get(sessionId)?.streaming) return
    sessions.value = await apiClient.deleteSession(sessionId)
    views.delete(sessionId)
    savePluginSelection(sessionId, [])
    storePendingTurn(sessionId, null)
    if (sessionId === activeSessionId.value || !sessions.value.some((item) => item.id === activeSessionId.value)) {
      await selectSession(sessions.value[0].id)
    }
  }

  // 清空当前会话的历史、记忆、待办和本会话信任授权。
  async function resetSession(): Promise<void> {
    if (!activeSessionId.value) return
    if (view.value.streaming) return
    await apiClient.resetSession(activeSessionId.value)
    const selection = view.value.pluginIds
    storePendingTurn(activeSessionId.value, null)
    views.delete(activeSessionId.value)
    await selectSession(activeSessionId.value, selection)
    sessions.value = await apiClient.listSessions()
  }

  // 清空所有会话并立即切换到新建的空白会话。
  async function clearSessions(): Promise<void> {
    if (busySessionIds.value.length) return
    const cleared = sessions.value
    const replacement = await apiClient.clearSessions()
    for (const { id } of cleared) {
      savePluginSelection(id, [])
      storePendingTurn(id, null)
    }
    sessions.value = [replacement]
    views.clear()
    await selectSession(replacement.id)
  }

  /**
   * 发起一次流式对话。
   * 该方法实现 Observer：API Adapter 每收到事件，就更新对应的页面状态。
   */
  async function sendMessage(text: string, recoverySessionId?: string): Promise<void> {
    const content = text.trim()
    if (!content || !activeSessionId.value || streaming.value) return

    const current = view.value
    error.value = ''
    current.error = ''
    current.pluginRetry = null
    current.streaming = true
    current.approval = null
    current.liveTrace = []
    current.liveTools = []
    const controller = new AbortController()
    current.controller = controller
    const sessionId = activeSessionId.value
    const selectedPlugins = pluginStatus.value === 'ready' ? current.pluginIds.slice() : []
    const historySize = current.state.historySize
    const turnId = `local_${Date.now()}_${++messageSequence}`
    const assistantIndex = current.messages.length + 1
    current.messages.push(
      { id: `${turnId}_user`, role: 'user', content },
      { id: `${turnId}_assistant`, role: 'assistant', content: '', trace: current.liveTrace },
    )
    const assistantMessage = current.messages[assistantIndex]
    current.pendingTurn = {
      content, historySize, recoverySessionId, assistant: assistantMessage,
      error: '这轮生成尚未确认完成，可检查已收到的内容。',
    }
    storePendingTurn(sessionId, current.pendingTurn)
    let completed = false

    try {
      await apiClient.streamChat(sessionId, content, (streamEvent) => {
        switch (streamEvent.event) {
          case 'fallback':
            current.usingJsonChat = true
            break
          case 'delta':
            assistantMessage.content += streamEvent.data.text
            break
          case 'trace':
            current.liveTrace.push(streamEvent.data)
            break
          case 'tool':
            current.liveTools.push(streamEvent.data)
            break
          case 'approval':
            current.approval = streamEvent.data
            break
          case 'error':
            if (streamEvent.data.pluginId) {
              throw new PluginUnavailableError(streamEvent.data.message, streamEvent.data.pluginId)
            }
            throw new Error(streamEvent.data.message)
          case 'done':
            completed = true
            current.pendingTurn = null
            storePendingTurn(sessionId, null)
            clearUnavailableTurn(recoverySessionId)
            assistantMessage.content = streamEvent.data.answer
            assistantMessage.model = streamEvent.data.model
            assistantMessage.durationMs = streamEvent.data.durationMs
            assistantMessage.usageTokens = streamEvent.data.usageTokens
            assistantMessage.trace = streamEvent.data.trace ?? current.liveTrace
            assistantMessage.artifacts = streamEvent.data.artifacts
            current.state = streamEvent.data.state
            current.approval = null
            break
        }
      }, controller.signal, selectedPlugins)
      if (!completed) throw new Error('生成连接提前断开，请重试。')
      sessions.value = await apiClient.listSessions()
    } catch (reason) {
      if (controller.signal.aborted) {
        if (!completed) assistantMessage.status = 'stopped'
        if (current.pendingTurn) current.pendingTurn.error = '已停止生成，可编辑原消息后再次发送。'
      } else if (reason instanceof PluginUnavailableError && !completed) {
        if (!assistantMessage.content && !current.liveTrace.length) {
          current.messages.splice(assistantIndex - 1, 2)
        }
        current.pluginRetry = { pluginId: reason.pluginId, content, message: reason.message }
        assistantMessage.status = 'failed'
        if (current.pendingTurn) current.pendingTurn.error = reason.message
      } else {
        current.error = toMessage(reason)
        if (!completed) assistantMessage.status = 'failed'
        if (current.pendingTurn) current.pendingTurn.error = current.error
      }
    } finally {
      if (current.pendingTurn) storePendingTurn(sessionId, current.pendingTurn)
      current.approval = null
      current.controller = null
      current.usingJsonChat = false
      current.streaming = false
    }
  }

  // 移除本轮接入失败的插件，重新发送原消息。
  async function retryWithoutPlugin(): Promise<void> {
    const retry = view.value.pluginRetry
    if (!retry || streaming.value) return
    selectPlugins(view.value.pluginIds.filter((id) => id !== retry.pluginId))
    await sendMessage(retry.content, view.value.pendingTurn?.recoverySessionId)
  }

  // 中断本轮流式连接，保留页面已接收的内容并标记停止。
  function stopGeneration(): void {
    if (!usingJsonChat.value) view.value.controller?.abort()
  }

  // 提交人工审批。trust=true 表示本会话后续危险工具不再重复询问。
  async function resolveApproval(allow: boolean, trust: boolean): Promise<void> {
    const current = view.value
    const approval = current.approval
    if (!approval) return
    const ok = await apiClient.approve(approval.requestId, allow, trust)
    if (!ok) error.value = '审批已过期或不存在。'
    if (current.approval?.requestId === approval.requestId) current.approval = null
  }

  async function updateModel(config: Partial<ModelConfigInput>): Promise<void> {
    modelState.value = await apiClient.updateModel(config)
  }

  async function testModel(config: ModelConfigInput, profileId?: string): Promise<ModelTestResult> {
    return apiClient.testModel(config, profileId)
  }

  async function saveModelProfile(name: string, config: ModelConfigInput, use: boolean, id?: string): Promise<void> {
    modelState.value = await apiClient.saveModelProfile(name, config, use, id)
  }

  // 刷新缓存会话中的全局工具权限。
  async function setToolDenied(tool: string, deny: boolean): Promise<void> {
    const guards = await apiClient.setToolDenied(tool, deny)
    for (const current of views.values()) current.state.guards = guards
  }

  async function activateModelProfile(id: string): Promise<void> {
    modelState.value = await apiClient.activateModelProfile(id)
  }

  async function deleteModelProfile(id: string): Promise<void> {
    modelState.value = await apiClient.deleteModelProfile(id)
  }

  function clearError(): void {
    error.value = ''
  }

  return {
    sessions,
    activeSessionId,
    activeSession,
    messages,
    state,
    modelState,
    liveTrace,
    liveTools,
    pendingApproval,
    loading,
    streaming,
    usingJsonChat,
    plugins,
    requiresPluginToken,
    pluginStatus,
    pluginIds,
    busySessionIds,
    recoverableInput: computed(() => view.value.pendingTurn?.content ?? unavailableTurn.value?.content ?? ''),
    recoverySessionId: computed(() => view.value.pendingTurn
      ? view.value.pendingTurn.recoverySessionId
      : unavailableTurn.value?.sessionId),
    streamError: computed(() => view.value.error),
    pluginRetry: computed(() => view.value.pluginRetry),
    error,
    initialize,
    selectSession,
    createSession,
    renameSession,
    deleteSession,
    clearSessions,
    resetSession,
    sendMessage,
    retryWithoutPlugin,
    stopGeneration,
    resolveApproval,
    updateModel,
    testModel,
    saveModelProfile,
    setToolDenied,
    activateModelProfile,
    deleteModelProfile,
    clearError,
    selectPlugins,
    refreshPlugins,
    retryPlugins,
  }
}

// 插件选择是此浏览器的会话偏好，存储不可用时仍可在当前页面使用。
function loadPluginSelection(sessionId: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(`harness:plugins:${sessionId}`) ?? '[]')
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, 6) : []
  } catch {
    return []
  }
}

// 仅保留有选择的会话，清空或删除时移除对应的存储项。
function savePluginSelection(sessionId: string, ids: string[]): void {
  try {
    const key = `harness:plugins:${sessionId}`
    if (ids.length) localStorage.setItem(key, JSON.stringify(ids))
    else localStorage.removeItem(key)
  } catch {
    // 会话内存保留选择，浏览器存储不可用时可继续聊天。
  }
}

// 使用当前浏览器标签页的存储恢复未完成的消息。
function storePendingTurn(id: string, turn: PendingTurn | null): void {
  try {
    const key = pendingTurnPrefix + id
    if (turn) sessionStorage.setItem(key, JSON.stringify(turn))
    else sessionStorage.removeItem(key)
  } catch {
    // 浏览器存储不可用时仍可在当前页面编辑原消息。
  }
}

function readPendingTurn(id: string): PendingTurn | null {
  try {
    const turn = JSON.parse(sessionStorage.getItem(pendingTurnPrefix + id) ?? 'null') as PendingTurn | null
    return turn && typeof turn.content === 'string' && Number.isSafeInteger(turn.historySize)
      && (turn.recoverySessionId === undefined || typeof turn.recoverySessionId === 'string')
      && typeof turn.error === 'string' && turn.assistant?.role === 'assistant'
      && typeof turn.assistant.content === 'string' ? turn : null
  } catch {
    return null
  }
}

// 已失效会话只恢复输入，避免把另一会话的工具轨迹混入当前对话。
function findUnavailableTurn(sessions: SessionMeta[]): { sessionId: string; content: string } | null {
  const activeIds = new Set(sessions.map(({ id }) => id))
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index)
      if (!key?.startsWith(pendingTurnPrefix)) continue
      const sessionId = key.slice(pendingTurnPrefix.length)
      if (activeIds.has(sessionId)) continue
      const turn = readPendingTurn(sessionId)
      if (turn?.content) return { sessionId, content: turn.content }
    }
  } catch {
    // 标签页存储不可用时，仍可正常打开会话。
  }
  return null
}

function toMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : '发生未知错误。'
}

