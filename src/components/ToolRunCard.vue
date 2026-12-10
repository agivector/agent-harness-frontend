<!--
作者：AGI|林溪
时间：2026-12-10
描述：为对话和观测面板展示可展开的工具调用卡片。
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ToolRun } from '../utils/toolRuns'

const toolLabels = new Map([
  ['calculator', '计算表达式'],
  ['get_time', '获取时间'],
  ['get_weather', '查询天气'],
  ['web_fetch', '读取网页'],
  ['fs_read', '读取文件'],
  ['fs_write', '写入文件'],
  ['fs_edit', '编辑文件'],
  ['fs_glob', '查找文件'],
  ['fs_grep', '搜索文件内容'],
  ['run_command', '运行命令'],
  ['memory', '操作会话记忆'],
  ['subagent', '委派子任务'],
  ['todo', '管理待办'],
])

const props = defineProps<{ run: ToolRun }>()
const copyFeedback = ref('')
const argumentsText = computed(() => {
  const args = props.run.args
  return args && Object.keys(args).length ? JSON.stringify(args, null, 2) : ''
})

// 按待办工具的两种参数格式显示此次操作。
const todo = computed(() => {
  const { name, args } = props.run
  if (name !== 'todo' || !args) return null
  const legacy = Object.prototype.hasOwnProperty.call(args, 'action')
  const operation = legacy ? args.action : args.command
  const text = legacy ? args.item : args.text
  const item = typeof text === 'string' ? text.trim() : ''
  switch (operation) {
    case 'add':
      return { title: '新增待办', item }
    case 'complete':
      return { title: '完成待办', item: /^\d+$/.test(item) ? `第 ${Number(item)} 项` : item }
    case 'done': {
      const index = args.index
      const position = typeof index === 'string' && /^\d+$/.test(index.trim()) ? Number(index) : index
      const label = typeof position === 'number' && Number.isSafeInteger(position) && position >= 0 ? `第 ${position + 1} 项` : ''
      return { title: '完成待办', item: label }
    }
    case 'list':
      return { title: '查看待办', item: '' }
    case 'clear':
      return { title: '清空待办', item: '' }
    default:
      return null
  }
})

const title = computed(() => todo.value?.title ?? toolLabels.get(props.run.name)
  ?? (props.run.name.startsWith('mcp__') ? '调用插件工具' : '调用工具'))

const summary = computed(() => {
  if (todo.value) return todo.value.item
  const { name, args } = props.run
  if (!args) return ''
  if (name === 'calculator' && typeof args.expression === 'string') return args.expression
  if (name === 'web_fetch' && typeof args.url === 'string') {
    try {
      const url = new URL(args.url)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.host
    } catch {
      return '网址格式无效'
    }
  }
  if (name.startsWith('fs_') && typeof args.path === 'string') {
    return args.path.split(/[/\\]/).filter(Boolean).pop() ?? ''
  }
  const count = Object.keys(args).length
  return count ? `${count} 个参数` : ''
})
const failed = computed(() => props.run.status === '已返回'
  && /^(错误[:：]|工具执行失败[:：]|命令失败，退出码)/.test(props.run.result ?? ''))
const statusLabel = computed(() => failed.value ? '执行失败' : props.run.status)

// 复制当前区块的原文本，避免带上界面标签。
async function copy(text: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    copyFeedback.value = `${label}已复制`
  } catch {
    copyFeedback.value = '无法复制，请选中文字手动复制。'
  }
}
</script>

<template>
  <details class="tool-run-card">
    <summary class="tool-card-summary">
      <span class="tool-card-icon" aria-hidden="true">&gt;_</span>
      <span class="tool-card-identity">
        <span class="tool-card-name">{{ title }}</span>
        <span v-if="summary" class="tool-card-preview" :title="summary">{{ summary }}</span>
      </span>
      <span class="tool-card-status" :data-status="statusLabel" role="status">{{ statusLabel }}</span>
      <span class="tool-card-chevron" aria-hidden="true"></span>
    </summary>

    <div class="tool-card-details">
      <p class="tool-card-tool-id">工具标识 <code>{{ run.name }}</code></p>
      <p v-if="run.approval" class="tool-card-approval">审批结果 · {{ run.approval }}</p>
      <div class="tool-card-block">
        <div class="tool-card-block-heading">
          <strong>调用参数</strong>
          <button v-if="argumentsText" type="button" class="tool-card-copy" aria-label="复制调用参数"
            @click="copy(argumentsText, '调用参数')">复制</button>
        </div>
        <pre v-if="argumentsText"><code>{{ argumentsText }}</code></pre>
        <p v-else class="tool-card-empty">无参数</p>
      </div>
      <div v-if="run.result !== undefined" class="tool-card-block">
        <div class="tool-card-block-heading">
          <strong>返回结果</strong>
          <button v-if="run.result" type="button" class="tool-card-copy" aria-label="复制返回结果"
            @click="copy(run.result, '返回结果')">复制</button>
        </div>
        <pre v-if="run.result"><code>{{ run.result }}</code></pre>
        <p v-else class="tool-card-empty">工具未返回文本</p>
      </div>
      <span v-if="copyFeedback" class="tool-card-feedback" role="status">{{ copyFeedback }}</span>
    </div>
  </details>
</template>

<style scoped>
.tool-run-card {
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--paper);
}

.tool-card-summary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 7px 11px;
  border-radius: inherit;
  cursor: pointer;
  list-style: none;
}

.tool-card-summary::-webkit-details-marker { display: none; }
.tool-card-summary:hover { background: var(--surface-raised); }
.tool-card-summary:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.tool-run-card[open] > .tool-card-summary { border-end-start-radius: 0; border-end-end-radius: 0; }

.tool-card-icon {
  display: grid;
  place-items: center;
  width: 27px;
  height: 27px;
  border-radius: 7px;
  color: var(--accent-strong);
  background: var(--accent-soft);
  font: 700 12px ui-monospace, monospace;
}

.tool-card-identity {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  min-width: 0;
}

.tool-card-name,
.tool-card-preview {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}

.tool-card-name { font-weight: 650; }
.tool-card-preview { color: var(--text-muted); }
.tool-run-card[open] .tool-card-name,
.tool-run-card[open] .tool-card-preview { white-space: normal; overflow-wrap: anywhere; }

.tool-card-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px;
  border-radius: 999px;
  color: var(--text-muted);
  background: var(--surface-soft);
  font-size: 12px;
  white-space: nowrap;
}

.tool-card-status::before {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  content: '';
}

.tool-card-status[data-status='已返回'] { color: #28634e; background: #e6f2e9; }
.tool-card-status[data-status='执行中'] { color: var(--accent-strong); background: var(--accent-soft); }
.tool-card-status[data-status='等待审批'] { color: var(--warning); background: #f8ebd7; }
.tool-card-status[data-status='执行失败'],
.tool-card-status[data-status='未执行'] { color: var(--danger); background: var(--danger-soft); }

.tool-card-chevron {
  width: 6px;
  height: 6px;
  margin: 0 2px 3px;
  border-right: 1.5px solid var(--text-muted);
  border-bottom: 1.5px solid var(--text-muted);
  transform: rotate(45deg);
}

.tool-run-card[open] .tool-card-chevron { margin-bottom: -3px; transform: rotate(225deg); }

.tool-card-details {
  display: grid;
  gap: 8px;
  padding: 6px 11px 11px;
  border-top: 1px solid var(--border);
}

.tool-card-block { min-width: 0; }
.tool-card-block-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 32px; }
.tool-card-block-heading strong { font-size: 12px; }
.tool-card-copy { min-height: 36px; padding: 0 8px; border: 0; border-radius: 7px; color: var(--accent-strong); background: transparent; font-size: 12px; }
.tool-card-copy:hover { background: var(--accent-soft); }
.tool-card-details pre { max-height: 180px; overflow: auto; margin: 0; padding: 9px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; }
.tool-card-tool-id { overflow-wrap: anywhere; }
.tool-card-tool-id, .tool-card-details .tool-card-approval, .tool-card-details .tool-card-empty, .tool-card-feedback { margin: 0; color: var(--text-muted); font-size: 12px; }
</style>
