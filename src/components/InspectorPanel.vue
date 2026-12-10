<!--
作者：AGI|林溪
时间：2026-12-09
描述：Agent 观测面板，按轨迹、工具、上下文和运行状态分区展示。
-->
<script setup lang="ts">
import { computed } from 'vue'
import { collectToolRuns, type ToolRun } from '../utils/toolRuns'
import type { AgentState, InspectorTab, ToolEvent, TraceEvent } from '../types'
import ContextTimeline from './ContextTimeline.vue'
import ExecutionSequence from './ExecutionSequence.vue'
import ToolRunCard from './ToolRunCard.vue'

const props = defineProps<{
  sessionId: string
  streaming: boolean
  state: AgentState
  liveTrace: TraceEvent[]
  liveTools: ToolEvent[]
  activeTab: InspectorTab
  toolsDisabled: boolean
}>()

const emit = defineEmits<{
  tabChange: [tab: InspectorTab]
  toolPermission: [name: string, deny: boolean]
  close: []
}>()

const tabLabels: Record<InspectorTab, string> = { trace: '执行过程', tools: '工具', context: '对话用量', state: '会话状态' }
const traces = computed(() => (props.liveTrace.length ? props.liveTrace : props.state.trace))
const tabs = Object.keys(tabLabels) as InspectorTab[]
const summary = computed(() => {
  const models = traces.value.filter((event) => event.kind === 'model').length
  const results = traces.value.filter((event) => event.kind === 'tool_result').length
  return [
    models ? `${models} 次模型调用` : '',
    results ? `${results} 条工具结果` : '',
  ].filter(Boolean).join('，')
})

function moveTab(event: KeyboardEvent): void {
  const tablist = event.currentTarget as HTMLElement
  const current = tabs.indexOf(props.activeTab)
  const destinations: Record<string, number> = {
    ArrowLeft: (current + tabs.length - 1) % tabs.length,
    ArrowRight: (current + 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  }
  const next = destinations[event.key]
  if (typeof next !== 'number') return
  event.preventDefault()
  emit('tabChange', tabs[next])
  tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
}

const deniedTools = computed(() => Array.isArray(props.state.guards.deniedTools) ? props.state.guards.deniedTools : [])
const memoryEntries = computed(() => Object.entries(props.state.memory))
const toolRuns = computed<ToolRun[]>(() => {
  const runs = collectToolRuns(traces.value, props.streaming)
  return runs.length ? runs : props.liveTools.map((tool, index) => ({
    id: `${tool.name}_${index}`,
    name: tool.name,
    status: '已返回',
    args: tool.args,
    result: tool.observation,
  }))
})
const contextParts = computed(() => props.state.context ? [
  ['给 Agent 的指令与技能', props.state.context.system ?? 0],
  ['聊天内容', props.state.context.history ?? 0],
  ['工具返回的内容', props.state.context.observations ?? 0],
  ['可用工具的说明', props.state.context.toolSchemas ?? 0],
] as const : [])

</script>

<template>
  <aside class="inspector" aria-label="Agent 观测面板">
    <div class="inspector-heading">
      <div>
        <h2>执行观测</h2>
      </div>
      <span class="trust-badge" :class="{ trusted: state.trustAllTools }">
        {{ state.trustAllTools ? '本会话已信任' : '审批保护中' }}
      </span>
      <button type="button" class="icon-button inspector-close" aria-label="关闭观测面板" @click="emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
    </div>

    <div class="tabs" role="tablist" aria-label="观测类型" @keydown="moveTab">
      <button v-for="(label, tab) in tabLabels" :key="tab" type="button" role="tab" :id="`inspector-tab-${tab}`" aria-controls="inspector-panel" :tabindex="activeTab === tab ? 0 : -1" :aria-selected="activeTab === tab" :class="{ active: activeTab === tab }" @click="emit('tabChange', tab)">
        {{ label }}
      </button>
    </div>

    <div id="inspector-panel" class="inspector-content" role="tabpanel" :aria-labelledby="`inspector-tab-${activeTab}`" tabindex="0">
      <section v-if="activeTab === 'trace'" class="panel-section">
        <div v-if="!traces.length" class="empty-copy inspector-empty">
          <strong>暂无执行记录</strong>
          <p>发送消息后可查看执行过程。</p>
        </div>
        <template v-else>
          <p v-if="summary" class="trace-summary">{{ summary }}</p>
          <details class="trace-details">
            <summary>执行时序图</summary>
            <ExecutionSequence :events="traces" />
          </details>
          <details class="trace-details">
            <summary>事件明细 · {{ traces.length }}</summary>
            <ol class="trace-list">
          <li v-for="(trace, index) in traces" :key="`${trace.kind}_${index}`">
            <span class="trace-index">{{ index + 1 }}</span>
            <div><strong>{{ trace.title }}</strong><p>{{ trace.detail }}</p><code>{{ trace.kind }}</code></div>
          </li>
            </ol>
          </details>
        </template>
      </section>

      <section v-else-if="activeTab === 'tools'" class="panel-section">
        <div v-if="toolRuns.length" class="tool-results">
          <ToolRunCard v-for="tool in toolRuns" :key="tool.id" :run="tool" />
        </div>
        <h3>已注册工具 <span>{{ state.tools.length }}</span></h3>
        <div class="tool-permissions">
          <label v-for="tool in state.toolCards" :key="tool.name" :title="tool.description">
            <code>{{ tool.name }}</code>
            <input type="checkbox" :aria-label="`允许工具 ${tool.name}`" :checked="!deniedTools.includes(tool.name)"
              :disabled="toolsDisabled" @change="emit('toolPermission', tool.name, !($event.target as HTMLInputElement).checked)" />
          </label>
        </div>
      </section>

      <section v-else-if="activeTab === 'context'" class="panel-section inspector-cards">
        <ContextTimeline :key="sessionId" :timeline="state.ctxTimeline" />
        <div class="inspector-card">
          <h3>聊天历史</h3>
          <p>会话共 <strong>{{ state.historySize }}</strong> 条消息，模型上下文保留
            <strong>{{ state.contextHistorySize ?? state.historySize }}</strong> 条。</p>
          <p v-if="state.lastCompact" class="muted-copy">
            上次整理从 {{ state.lastCompact.before }} 条减至 {{ state.lastCompact.after }} 条。
            {{ state.lastCompact.mode === 'summary' ? '较早的内容已合并为摘要。' : '保留了最近的消息。' }}
          </p>
          <p v-else class="muted-copy">历史超过 {{ state.compactCfg.threshold }} 条时自动整理，并保留最近 {{ state.compactCfg.keepRecent }} 条消息。</p>
        </div>
        <details v-if="state.context" class="inspector-card inspector-details">
          <summary>查看最近一轮的用量明细</summary>
          <p class="muted-copy">Token 是模型处理文字的单位。这里按文本长度粗估输入用量，实际用量以模型服务商为准。</p>
          <div v-for="[label, usage] in contextParts" :key="label" class="context-part">
            <div><span>{{ label }}</span><strong>{{ usage.toLocaleString('zh-CN') }} Token</strong></div>
            <progress :aria-label="label" :value="usage" :max="state.context.total || 1"></progress>
          </div>
        </details>
      </section>

      <section v-else class="panel-section inspector-cards">
        <div class="inspector-card">
          <h3>已记住的信息</h3>
          <dl v-if="memoryEntries.length" class="status-list">
            <div v-for="[key, value] in memoryEntries" :key="key"><dt>{{ key }}</dt><dd>{{ value }}</dd></div>
          </dl>
          <p v-else class="muted-copy">还没有保存记忆。可以在对话里请 Agent 记住一项偏好。</p>
        </div>
        <div class="inspector-card">
          <h3>待办事项</h3>
          <ul v-if="state.todos.length" class="status-list">
            <li v-for="(todo, index) in state.todos" :key="index">
              <span>{{ todo.text }}</span>
              <small>{{ todo.done ? '已完成' : '待完成' }}</small>
            </li>
          </ul>
          <p v-else class="muted-copy">还没有待办。可以在对话里请 Agent 添加一项任务。</p>
        </div>
        <div class="inspector-card">
          <h3>可用技能</h3>
          <dl v-if="state.skills.length" class="status-list">
            <div v-for="skill in state.skills" :key="skill.name">
              <dt>{{ skill.name === 'research-summary' ? '调研总结' : skill.name }}</dt>
              <dd v-if="skill.name === 'research-summary'">在调研或汇总时，帮助 Agent 整理结论和依据。</dd>
              <dd v-else-if="skill.description">{{ skill.description }}</dd>
            </div>
          </dl>
          <p v-else class="muted-copy">当前没有可用技能。</p>
        </div>
        <div class="inspector-card">
          <h3>安全规则</h3>
          <dl v-if="typeof state.guards.maxInputLength === 'number'" class="status-list">
            <div><dt>单条消息输入上限</dt><dd>{{ state.guards.maxInputLength.toLocaleString('zh-CN') }} 字符</dd></div>
            <div><dt>手动禁用的工具</dt><dd>{{ deniedTools.length ? deniedTools.join('、') : '无' }}</dd></div>
          </dl>
          <p v-else class="muted-copy">等待加载安全规则。</p>
        </div>
      </section>
    </div>
  </aside>
</template>

