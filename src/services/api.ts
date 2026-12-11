/**
 * 作者：AGI|林溪
 * 时间：2026-12-09
 * 描述：后端 HTTP 与 SSE 协议适配器，向页面提供稳定、易测试的 API 门面。
 */

import type {
  AgentState,
  ChatMessage,
  ModelConfigInput,
  ModelState,
  ModelTestResult,
  PluginProfile,
  PluginSummary,
  SessionMeta,
  StreamEvent,
  StreamEventMap,
  StreamEventName,
} from '../types'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8090').replace(/\/$/, '')

type StreamObserver = (message: StreamEvent) => void

export class PluginUnavailableError extends Error {
  constructor(message: string, readonly pluginId: string) {
    super(message)
  }
}

/**
 * API 门面（Facade）。
 *
 * 组件只调用语义化方法，不关心 URL、请求头和 SSE 分片细节。
 */
export class ApiClient {
  /**
   * 发送普通 JSON 请求。
   * @param path 后端接口路径。
   * @param options Fetch 请求选项。
   * @returns 已解析的 JSON 结果。
   */
  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      const detail = payload.detail
      if (typeof detail?.pluginId === 'string' && typeof detail.message === 'string') {
        throw new PluginUnavailableError(detail.message, detail.pluginId)
      }
      const message = typeof payload.detail === 'string' ? payload.detail : `请求失败：${response.status}`
      throw new Error(message)
    }
    return payload as T
  }

  async listSessions(): Promise<SessionMeta[]> {
    const payload = await this.request<{ sessions: SessionMeta[] }>('/api/sessions')
    return payload.sessions
  }

  async createSession(): Promise<SessionMeta> {
    const payload = await this.request<{ session: SessionMeta }>('/api/sessions', { method: 'POST' })
    return payload.session
  }

  // 保存指定会话的人工标题。
  async renameSession(sessionId: string, title: string): Promise<SessionMeta> {
    const payload = await this.request<{ session: SessionMeta }>('/api/sessions/rename', {
      method: 'POST',
      body: JSON.stringify({ sessionId, title }),
    })
    return payload.session
  }

  // 预览地址只使用服务端返回的工具调用编号。
  htmlPreviewUrl(sessionId: string, artifactId: string): string {
    return `${API_BASE_URL}/api/sessions/${encodeURIComponent(sessionId)}/html/${encodeURIComponent(artifactId)}`
  }

  async deleteSession(sessionId: string): Promise<SessionMeta[]> {
    const payload = await this.request<{ sessions: SessionMeta[] }>('/api/sessions/delete', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    })
    return payload.sessions
  }

  // 清空会话列表并取得服务端创建的初始空会话。
  async clearSessions(): Promise<SessionMeta> {
    const payload = await this.request<{ session: SessionMeta }>('/api/sessions/clear', { method: 'POST' })
    return payload.session
  }

  async getHistory(sessionId: string): Promise<ChatMessage[]> {
    const payload = await this.request<{ history: Array<Omit<ChatMessage, 'id'>> }>(
      `/api/history?sessionId=${encodeURIComponent(sessionId)}`,
    )
    return payload.history.map((message, index) => ({ ...message, id: `${sessionId}_${index}` }))
  }

  async getState(sessionId: string): Promise<AgentState> {
    return this.request<AgentState>(`/api/state?sessionId=${encodeURIComponent(sessionId)}`)
  }

  async resetSession(sessionId: string): Promise<void> {
    await this.request('/api/reset', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    })
  }

  /**
   * 读取 fetch 流并按 SSE 空行边界拆帧。
   * @param sessionId 当前会话标识。
   * @param message 用户输入。
   * @param observer Observer 回调，每收到一个服务端事件就通知应用层。
   * @param signal 用户停止生成时用于中断 HTTP 连接。
   */
  async streamChat(sessionId: string, message: string, observer: StreamObserver, signal?: AbortSignal, pluginIds: string[] = []): Promise<void> {
    const body = JSON.stringify({ sessionId, message, pluginIds })
    const response = await fetch(`${API_BASE_URL}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal,
    })
    if (response.status === 404 || response.status === 405) {
      await response.body?.cancel()
      observer({ event: 'fallback', data: { mode: 'json' } })
      const result = await this.request<StreamEventMap['done']>('/api/chat', {
        method: 'POST',
        body,
        signal,
      })
      observer({ event: 'done', data: result })
      return
    }
    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      const detail = payload?.detail
      throw new Error(typeof detail === 'string' ? detail : `流式请求失败：${response.status}`)
    }
    if (!response.body) {
      throw new Error('流式响应缺少内容，请重试。')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    const dispatchFrame = (frame: string): void => {
      let eventName = ''
      const dataLines: string[] = []
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim()
        if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
      }
      if (!eventName || !dataLines.length) return
      if (!['delta', 'trace', 'tool', 'approval', 'done', 'error'].includes(eventName)) return
      const name = eventName as StreamEventName
      observer({ event: name, data: JSON.parse(dataLines.join('\n')) } as StreamEvent)
    }

    try {
      while (true) {
        const { done, value } = await reader.read()
        buffer = (buffer + decoder.decode(value, { stream: !done })).replace(/\r\n/g, '\n')
        const frames = buffer.split('\n\n')
        buffer = frames.pop() || ''
        frames.forEach(dispatchFrame)
        if (done) break
      }
    } finally {
      await reader.cancel().catch(() => undefined)
      reader.releaseLock()
    }
  }

  async approve(requestId: string, allow: boolean, trust: boolean): Promise<boolean> {
    const payload = await this.request<{ ok: boolean }>('/api/approve', {
      method: 'POST',
      body: JSON.stringify({ requestId, allow, trust }),
    })
    return payload.ok
  }

  async getModel(): Promise<ModelState> {
    return this.request<ModelState>('/api/model')
  }

  async updateModel(config: Partial<ModelConfigInput>): Promise<ModelState> {
    return this.request<ModelState>('/api/model', {
      method: 'POST',
      body: JSON.stringify({ ...config, apiKey: config.apiKey || undefined }),
    })
  }

  async testModel(config: ModelConfigInput, profileId?: string): Promise<ModelTestResult> {
    return this.request('/api/model/test', {
      method: 'POST',
      body: JSON.stringify({ ...config, apiKey: config.apiKey.trim() || undefined, profileId }),
    })
  }

  async saveModelProfile(name: string, config: ModelConfigInput, use: boolean, id?: string): Promise<ModelState> {
    return this.request<ModelState>('/api/model/profiles', {
      method: 'POST',
      body: JSON.stringify({ name, ...config, use, id }),
    })
  }

  setToolDenied(tool: string, deny: boolean): Promise<Record<string, unknown>> {
    return this.request('/api/deny', { method: 'POST', body: JSON.stringify({ tool, deny }) })
  }

  async activateModelProfile(id: string): Promise<ModelState> {
    return this.request<ModelState>('/api/model/profiles/activate', {
      method: 'POST',
      body: JSON.stringify({ id }),
    })
  }

  async deleteModelProfile(id: string): Promise<ModelState> {
    return this.request<ModelState>('/api/model/profiles/delete', {
      method: 'POST',
      body: JSON.stringify({ id }),
    })
  }

  // 连接后端配置的服务标识，并取得服务发现结果。
  listPlugins(): Promise<{ plugins: PluginSummary[]; requiresToken: boolean }> {
    return this.request('/api/mcp/catalog')
  }

  editPlugins(token: string): Promise<{ plugins: PluginProfile[] }> {
    return this.request('/api/mcp/profiles', { headers: { 'X-MCP-Admin-Token': token } })
  }

  savePlugin(id: string, config: Record<string, unknown>, token: string): Promise<{ plugins: PluginProfile[] }> {
    return this.request('/api/mcp/profiles', {
      method: 'POST',
      headers: { 'X-MCP-Admin-Token': token },
      body: JSON.stringify({ id, config }),
    })
  }

  testPlugin(id: string, config: Record<string, unknown> | null, token: string): Promise<{ tools: string[] }> {
    return this.request('/api/mcp/profiles/test', {
      method: 'POST',
      headers: { 'X-MCP-Admin-Token': token },
      body: JSON.stringify({ id, config }),
    })
  }

  deletePlugin(id: string, token: string): Promise<{ plugins: PluginProfile[] }> {
    return this.request(`/api/mcp/profiles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-MCP-Admin-Token': token },
    })
  }

}

export const apiClient = new ApiClient()

