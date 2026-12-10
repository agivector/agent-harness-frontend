<!--
作者：AGI|林溪
时间：2026-12-09
描述：会话导航组件，只负责展示和派发用户操作，不直接访问后端。
-->
<script setup lang="ts">
import { ref } from 'vue'
import { author } from '../../package.json'
import type { SessionMeta } from '../types'

defineProps<{
  sessions: SessionMeta[]
  activeId: string
  loading: boolean
  busyIds: string[]
}>()

const emit = defineEmits<{
  select: [sessionId: string]
  create: []
  delete: [sessionId: string]
  rename: [sessionId: string]
  reset: []
  clear: []
  openModel: []
}>()

const clearDialog = ref<HTMLDialogElement | null>(null)
const aboutDialog = ref<HTMLDialogElement | null>(null)

function closeSessionActions(event: Event): void {
  const details = (event.currentTarget as HTMLElement).closest('details')
  if (!details || !details.open) return
  details.open = false
  if (event.type === 'keydown') details.querySelector('summary')?.focus()
}

// 等用户明确确认后，将批量清空交给页面应用服务。
function confirmClear(): void {
  clearDialog.value?.close()
  emit('clear')
}

// 将会话时间格式化为本地时区的简短日期。
function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}
</script>

<template>
  <aside class="sidebar" aria-label="会话导航">
    <div class="brand"><strong>Agent Harness</strong></div>

    <button class="new-session secondary-button" type="button" aria-label="新建会话" :disabled="loading" @click="emit('create')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      新建会话
    </button>

    <label class="mobile-session-picker">
      <span class="sr-only">切换会话</span>
      <select :value="activeId" :disabled="loading" aria-label="切换会话" @change="emit('select', ($event.target as HTMLSelectElement).value)">
        <option v-for="session in sessions" :key="session.id" :value="session.id">{{ session.title }}</option>
      </select>
    </label>

    <details class="mobile-session-actions" @keydown.esc.stop="closeSessionActions">
      <summary class="secondary-button" aria-label="会话操作">会话操作</summary>
      <div class="session-action-buttons" @click="closeSessionActions">
        <button type="button" class="text-button" :disabled="loading || !activeId" @click="emit('rename', activeId)">重命名当前会话</button>
        <button type="button" class="text-button danger-text" :disabled="loading || !activeId || busyIds.includes(activeId)" @click="emit('reset')">清空当前会话</button>
        <button type="button" class="text-button danger-text" :disabled="loading || !sessions.length || !!busyIds.length" @click="clearDialog?.showModal()">清空全部会话</button>
      </div>
    </details>

    <nav class="session-list" aria-label="会话列表">
      <p v-if="!sessions.length" class="empty-copy">暂无会话</p>
      <article
        v-for="session in sessions"
        :key="session.id"
        class="session-item"
        :class="{ active: session.id === activeId }"
      >
        <button type="button" class="session-main" :aria-current="session.id === activeId ? 'true' : undefined" :disabled="loading" @click="emit('select', session.id)">
          <span class="session-title">{{ session.title }}</span>
          <span class="session-meta" :class="{ 'session-running': busyIds.includes(session.id) }">
            {{ busyIds.includes(session.id) ? '生成中' : `${session.historySize} 条消息 · ${formatTime(session.updatedAt)}` }}
          </span>
        </button>
        <button type="button" class="icon-button session-rename" :disabled="loading"
          :aria-label="`重命名会话 ${session.title}`" title="重命名会话" aria-haspopup="dialog" @click="emit('rename', session.id)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6 4 4M5 19l1-4L16 5a2.8 2.8 0 0 1 4 4L10 19l-5 1z" /></svg>
        </button>
        <button
          type="button"
          class="icon-button danger-ghost"
          :disabled="loading || busyIds.includes(session.id)"
          :aria-label="`删除会话 ${session.title}`"
          @click="emit('delete', session.id)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5" /></svg>
        </button>
      </article>
    </nav>

    <div class="sidebar-footer">
      <button class="text-button clear-sessions" type="button" :disabled="loading || !sessions.length || !!busyIds.length" @click="clearDialog?.showModal()">
        清空全部会话
      </button>
      <button class="text-button sidebar-about" type="button" aria-haspopup="dialog" @click="aboutDialog?.showModal()">关于</button>
      <button class="icon-button sidebar-settings" type="button" title="模型设置" aria-label="模型设置" :disabled="loading" @click="emit('openModel')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3.8 9.5 6 7.8 7 5.6 6.4 3.8 9.6l1.6 1.6v1.6l-1.6 1.6 1.8 3.2 2.2-.6 1.7 1 .5 2.2h4l.5-2.2 1.7-1 2.2.6 1.8-3.2-1.6-1.6v-1.6l1.6-1.6-1.8-3.2-2.2.6-1.7-1-.5-2.2z" /><circle cx="12" cy="12" r="3" /></svg>
      </button>
    </div>
  </aside>
  <Teleport to="body">
    <dialog ref="aboutDialog" class="modal about-dialog" aria-labelledby="about-dialog-title" @click.self="aboutDialog?.close()">
      <header class="about-hero">
        <div class="about-orbit" aria-hidden="true"></div>
        <button type="button" class="icon-button about-close" aria-label="关闭关于" autofocus @click="aboutDialog?.close()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
        <h2 id="about-dialog-title"><span class="sr-only">关于 </span>Agent Harness</h2>
        <p class="about-tagline">可编排、可观测的智能体工作台</p>
        <p class="about-intro">面向复杂任务，将模型推理、工具执行、人工审批与产物交付纳入同一条可追踪的执行链路。</p>
      </header>
      <div class="about-body">
        <dl class="about-capabilities">
          <div>
            <dt>多步任务编排</dt>
            <dd>串联技能、模型调用与工具执行，将独立子任务委派给子代理。</dd>
          </div>
          <div>
            <dt>模型与推理配置</dt>
            <dd>接入 OpenAI 兼容模型，支持连通测试、配置档案和推理强度调节。</dd>
          </div>
          <div>
            <dt>MCP 工具集成</dt>
            <dd>接入本地和远程 MCP 服务，支持表单或 JSON 配置，按会话启用插件。</dd>
          </div>
          <div>
            <dt>执行观测与审批</dt>
            <dd>实时查看模型调用和工具结果，追踪上下文用量，并审批需要授权的命令。</dd>
          </div>
          <div>
            <dt>长会话与状态管理</dt>
            <dd>自动压缩模型上下文，保留聊天记录与产物入口，并管理会话记忆和待办。</dd>
          </div>
          <div>
            <dt>产物生成与预览</dt>
            <dd>在工作区生成文件，直接在对话内预览 HTML，或在新标签页打开。</dd>
          </div>
        </dl>
        <footer class="about-credit">
          <span>作者与维护者</span>
          <div><strong>{{ author }}</strong><span>高级 AI 工程师</span></div>
        </footer>
      </div>
    </dialog>
    <dialog ref="clearDialog" class="modal clear-dialog" aria-labelledby="clear-dialog-title" aria-describedby="clear-dialog-description">
      <div class="modal-body">
        <h2 id="clear-dialog-title">清空全部会话？</h2>
        <p id="clear-dialog-description">将删除当前的 {{ sessions.length }} 个会话及其历史，并创建一个空白会话。</p>
        <form method="dialog" class="modal-actions">
          <button class="secondary-button" autofocus>取消</button>
          <button class="danger-button" type="button" :disabled="loading" @click="confirmClear">确认清空</button>
        </form>
      </div>
    </dialog>
  </Teleport>
</template>

