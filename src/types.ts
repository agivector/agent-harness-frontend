/**
 * 作者：AGI|林溪
 * 时间：2026-12-09
 * 描述：集中定义前后端交互类型，让组件不再依赖零散的匿名对象。
 */

export type MessageRole = 'user' | 'assistant'

export interface SessionMeta {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  historySize: number
}

export interface ChatMessage {
  id: string
  role: MessageRole
  content: string
  model?: string | null
  durationMs?: number | null
  usageTokens?: number | null
  status?: 'stopped' | 'failed'
  trace?: TraceEvent[] | null
  artifacts?: HtmlArtifact[]
}

export interface HtmlArtifact {
  id: string
  path: string
}

export interface TraceEvent {
  kind: string
  title: string
  detail: string
  data?: {
    toolId?: string
    tool?: string
    args?: Record<string, unknown>
    observation?: string
  }
}

export interface ToolEvent {
  name: string
  args: Record<string, unknown>
  observation: string
}

export interface ApprovalEvent {
  requestId: string
  tool: string
  args: Record<string, unknown>
  reason: string
  timeout: number
}

export interface ContextStats {
  system?: number
  history?: number
  observations?: number
  toolSchemas?: number
  total?: number
  [key: string]: unknown
}

export interface ContextTimelineEntry {
  turn: number
  tokens: number
  messages: number
  compacted: boolean
}

export interface CompactState {
  before: number
  older: number
  keep: number
  after: number
  mode: string
}

export interface McpState {
  connected: boolean
  server: string
  serverLabel?: string
  tools: string[]
  servers?: Array<{ id: string; label: string }>
}

export type InspectorTab = 'trace' | 'tools' | 'context' | 'state'

export interface PluginSummary {
  id: string
  label: string
  transport: 'stdio' | 'http'
  editable: boolean
  status: 'ready' | 'failed' | 'unchecked'
}

export interface PluginProfile extends PluginSummary {
  url: string
  command: string
  args: string[]
  env: Record<string, string>
  headers: Record<string, string>
}

export interface ToolCard {
  name: string
  description?: string
  parameters?: Record<string, unknown>
}

export interface SkillInfo {
  name: string
  description?: string
  path?: string
}

export interface AgentState {
  sessionId?: string
  historySize: number
  contextHistorySize?: number
  memory: Record<string, string>
  todos: Array<Record<string, unknown>>
  tools: string[]
  toolCards: ToolCard[]
  guards: Record<string, unknown>
  skills: SkillInfo[]
  trace: TraceEvent[]
  context: ContextStats | null
  ctxTimeline: ContextTimelineEntry[]
  lastCompact: CompactState | null
  compactCfg: {
    threshold: number
    keepRecent: number
  }
  modelName: string
  mcp: McpState
  trustAllTools: boolean
}

export interface ModelProfile {
  id: string
  name: string
  base_url?: string
  endpoint?: string
  model?: string
  reasoning_effort?: string
}

export interface ModelConfigInput {
  baseUrl: string
  endpoint: string
  apiKey: string
  model: string
  reasoningEffort: string
}

export interface ModelTestResult {
  ok: boolean
  mode: 'mock' | 'provider'
  reply: string
}

export interface ModelState {
  baseUrl: string
  endpoint: string
  model: string
  reasoningEffort: string
  mock: boolean
  mode: string
  activeId: string
  profiles: ModelProfile[]
}

export interface StreamEventMap {
  fallback: { mode: 'json' }
  delta: { text: string }
  trace: TraceEvent
  tool: ToolEvent
  approval: ApprovalEvent
  done: {
    answer: string
    sessionId: string
    model: string
    durationMs: number
    usageTokens: number | null
    state: AgentState
    trace?: TraceEvent[]
    artifacts?: HtmlArtifact[]
  }
  error: { message: string; pluginId?: string; pluginLabel?: string }
}

export type StreamEventName = keyof StreamEventMap

// 把事件名和数据绑定为可判别联合类型，switch 后 TypeScript 能自动缩小类型。
export type StreamEvent = {
  [Name in StreamEventName]: { event: Name; data: StreamEventMap[Name] }
}[StreamEventName]

