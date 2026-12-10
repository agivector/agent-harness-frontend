<!--
作者：AGI|林溪
时间：2026-12-09
描述：管理插件档案，支持表单、JSON 编辑与连接测试。
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { apiClient } from '../services/api'
import type { PluginProfile } from '../types'

type Field = { name: string; value: string }
type Draft = Omit<PluginProfile, 'headers' | 'env' | 'editable' | 'status'> & { fields: Field[] }
const props = defineProps<{ requiresToken: boolean }>()
const emit = defineEmits<{ close: []; updated: []; select: [id: string] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const profiles = ref<PluginProfile[]>([])
const token = ref('')
const busy = ref(false)
const ready = ref(!props.requiresToken)
const message = ref('')
const failed = ref(false)
const tools = ref<string[]>([])
const mode = ref<'form' | 'json'>('form')
const json = ref('')
const editingId = ref('')
const savedId = ref('')
const draft = ref<Draft>(emptyDraft())

// 生成新的草稿，避免新增时沿用上次输入的凭据。
function emptyDraft(): Draft {
  return { id: '', label: '', transport: 'http', url: '', command: '', args: [], fields: [] }
}

// 把当前表单转换为标准 MCP 配置，Header 和环境变量使用键值对。
function toConfig(): Record<string, unknown> {
  const current = draft.value
  const fields: Record<string, string> = {}
  for (const field of current.fields) {
    if (!field.name.trim() && !field.value) continue
    const name = field.name.trim()
    if (!name || Object.keys(fields).some((key) => key.toLowerCase() === name.toLowerCase())) {
      throw new Error('请填写有效且不重复的键名。')
    }
    Object.defineProperty(fields, name, { value: field.value, enumerable: true })
  }
  return current.transport === 'http'
    ? { name: current.label, url: current.url.trim(), headers: fields }
    : { name: current.label, command: current.command.trim(), args: current.args.filter((arg) => arg !== ''), env: fields }
}

// 解析单个插件或只包含一个插件的标准 mcpServers JSON。
function fromJson(): { id: string; config: Record<string, unknown> } {
  const parsed = JSON.parse(json.value) as Record<string, unknown> | null
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('请输入 JSON 对象。')
  if ('mcpServers' in parsed) {
    const entries = Object.entries(parsed.mcpServers ?? {})
    if (entries.length !== 1) throw new Error('这里一次编辑一个插件。')
    const [id, config] = entries[0]
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('插件配置应为对象。')
    if (editingId.value && editingId.value !== id) throw new Error('已有插件的 ID 保持不变。')
    return { id, config: config as Record<string, unknown> }
  }
  return { id: draft.value.id.trim(), config: parsed }
}

// 将配置填回表单，JSON 中的 Header 和环境变量逐项可编辑。
function fill(id: string, config: Record<string, unknown>): void {
  const transport = typeof config.url === 'string' ? 'http' : 'stdio'
  const values = transport === 'http' ? config.headers : config.env
  if (values != null && (typeof values !== 'object' || Array.isArray(values))) throw new Error('配置项应为键值对。')
  if (config.args != null && (!Array.isArray(config.args) || config.args.some((arg) => typeof arg !== 'string'))) {
    throw new Error('启动参数应为字符串数组。')
  }
  const fields = Object.entries(values ?? {}).map(([name, value]) => {
    if (typeof value !== 'string') throw new Error('配置项的值应为字符串。')
    return { name, value }
  })
  draft.value = {
    id, label: typeof config.name === 'string' ? config.name : id, transport, fields,
    url: typeof config.url === 'string' ? config.url : '',
    command: typeof config.command === 'string' ? config.command : '',
    args: Array.isArray(config.args) ? config.args : [],
  }
}

// 使用当前输入转换视图，保留尚未保存的配置。
function switchMode(next: 'form' | 'json'): void {
  if (mode.value === next) return
  try {
    if (next === 'json') json.value = JSON.stringify({ mcpServers: { [draft.value.id || 'my-plugin']: toConfig() } }, null, 2)
    else {
      const { id, config } = fromJson()
      fill(id, config)
    }
    mode.value = next
    message.value = ''
  } catch (reason) {
    failed.value = true
    message.value = reason instanceof Error ? reason.message : '无法转换配置。'
  }
}

// 载入服务端脱敏后的档案。
function edit(profile: PluginProfile): void {
  const config = { ...profile, name: profile.label }
  if (!config.url) delete (config as Partial<typeof config>).url
  fill(profile.id, config)
  editingId.value = profile.id
  savedId.value = profile.id
  mode.value = 'form'
  message.value = ''
  tools.value = []
}

// 清空编辑器并开始新增。
function create(): void {
  draft.value = emptyDraft()
  editingId.value = ''
  savedId.value = ''
  tools.value = []
  mode.value = 'form'
  message.value = ''
}

// 统一处理管理请求的等待状态和错误。
const feedbackAction = ref<'test' | 'save' | 'load' | 'remove'>('load')

async function run(operation: typeof feedbackAction.value, action: () => Promise<void>): Promise<void> {
  if (busy.value) return
  feedbackAction.value = operation
  busy.value = true
  message.value = ''
  failed.value = false
  try {
    await action()
  } catch (reason) {
    failed.value = true
    message.value = reason instanceof Error ? reason.message : '插件操作失败。'
  } finally {
    busy.value = false
  }
}

// 根据当前编辑模式获取配置，并校验用于保存和测试的 ID。
function input(): { id: string; config: Record<string, unknown> } {
  const result = mode.value === 'json' ? fromJson() : { id: draft.value.id.trim(), config: toConfig() }
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(result.id)) throw new Error('请输入插件 ID，例如 docs-server。')
  return result
}

// 保存后重新载入脱敏配置，清除表单内的明文。
async function save(): Promise<void> {
  await run('save', async () => {
    const { id, config } = input()
    const result = await apiClient.savePlugin(id, config, token.value)
    profiles.value = result.plugins
    const saved = result.plugins.find((profile) => profile.id === id)
    if (saved) edit(saved)
    json.value = ''
    message.value = '配置已保存。'
    emit('updated')
  })
}

// 测试当前草稿，显示远程发现的工具。
async function test(): Promise<void> {
  await run('test', async () => {
    tools.value = []
    const { id, config } = input()
    const result = await apiClient.testPlugin(id, config, token.value)
    tools.value = result.tools
    message.value = `连接成功，发现 ${result.tools.length} 项工具。`
    emit('updated')
  })
}

// 已登记插件的敏感字段由后端填充。
async function load(): Promise<void> {
  await run('load', async () => {
    profiles.value = (await apiClient.editPlugins(token.value)).plugins
    ready.value = true
  })
}

// 删除配置并返回新增页面。
async function remove(): Promise<void> {
  if (!editingId.value || !window.confirm('删除此插件配置？')) return
  await run('remove', async () => {
    profiles.value = (await apiClient.deletePlugin(editingId.value, token.value)).plugins
    create()
    emit('updated')
  })
}

onMounted(() => {
  dialog.value?.showModal()
  if (!props.requiresToken) void load()
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal plugin-editor" aria-labelledby="plugin-editor-title" @close="emit('close')">
      <header class="modal-header">
        <h2 id="plugin-editor-title">插件管理</h2>
        <button type="button" class="icon-button plugin-editor-close" aria-label="关闭" @click="dialog?.close()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <div class="modal-body plugin-editor-body" :class="{ 'has-config': ready }">
        <form v-if="!ready" class="plugin-fields" @submit.prevent="load">
          <label>管理令牌 <input v-model="token" type="password" autocomplete="off" required /></label>
          <button class="primary-button" :disabled="busy">打开配置</button>
        </form>
        <div v-else class="plugin-editor-grid">
          <nav class="plugin-library" aria-label="已保存插件">
            <div class="plugin-library-heading">
              <h3>已保存插件</h3>
              <button type="button" class="icon-button" aria-label="新增插件" title="新增插件" :disabled="busy" @click="create">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </button>
            </div>
            <p v-if="!profiles.some((profile) => profile.editable)" class="muted-copy">暂无插件</p>
            <button v-for="profile in profiles.filter((item) => item.editable)" :key="profile.id" type="button"
              :class="{ selected: profile.id === editingId }" :aria-pressed="profile.id === editingId" :disabled="busy" @click="edit(profile)">
              <strong>{{ profile.label }}</strong><small>{{ profile.transport === 'http' ? '远程服务' : '本地进程' }}</small>
            </button>
          </nav>
          <form class="plugin-fields" @submit.prevent="save">
            <div class="plugin-editor-heading">
              <h3>{{ editingId ? '编辑插件' : '添加插件' }}</h3>
              <div class="editor-switch" aria-label="配置方式">
                <button type="button" :aria-pressed="mode === 'form'" :disabled="busy" @click="switchMode('form')">表单</button>
                <button type="button" :aria-pressed="mode === 'json'" :disabled="busy" @click="switchMode('json')">JSON</button>
              </div>
            </div>
            <template v-if="mode === 'form'">
              <div class="plugin-two-fields">
                <label>插件 ID <input v-model="draft.id" placeholder="docs-server" :readonly="!!editingId" required /></label>
                <label>显示名称 <input v-model="draft.label" placeholder="文档检索" required /></label>
              </div>
              <label>传输方式
                <select v-model="draft.transport" @change="draft.fields = []">
                  <option value="http">Streamable HTTP</option><option value="stdio">stdio</option>
                </select>
              </label>
              <label v-if="draft.transport === 'http'">服务 URL <input v-model="draft.url" type="url" placeholder="https://example.com/mcp" required /></label>
              <template v-else>
                <label>启动程序 <input v-model="draft.command" placeholder="/path/to/mcp-server" required /></label>
                <div v-for="(_, index) in draft.args" :key="index" class="plugin-key-row">
                  <input v-model="draft.args[index]" :aria-label="`参数 ${index + 1}`" />
                  <button type="button" class="text-button" @click="draft.args.splice(index, 1)">移除参数</button>
                </div>
                <button type="button" class="secondary-button compact" @click="draft.args.push('')">添加参数</button>
              </template>
              <div class="plugin-field-group">
                <div class="plugin-editor-heading">
                  <strong>{{ draft.transport === 'http' ? '请求头' : '环境变量' }}</strong>
                  <button type="button" class="text-button compact" @click="draft.fields.push({ name: '', value: '' })">添加一行</button>
                </div>
                <div v-for="(field, index) in draft.fields" :key="index" class="plugin-key-row">
                  <input v-model="field.name" :aria-label="`名称 ${index + 1}`" :placeholder="draft.transport === 'http' ? 'Authorization' : '变量名称'" />
                  <input v-model="field.value" type="password" autocomplete="off" :aria-label="`值 ${index + 1}`" :placeholder="editingId ? '留空保留已存值' : '值'" />
                  <button type="button" class="text-button" @click="draft.fields.splice(index, 1)">移除</button>
                </div>
              </div>
            </template>
            <label v-else>插件 JSON <textarea v-model="json" spellcheck="false" rows="12"></textarea></label>
            <div class="plugin-editor-actions">
              <button v-if="editingId" type="button" class="text-button danger-text" :disabled="busy" @click="remove">删除</button>
              <button type="button" class="secondary-button" :disabled="busy" @click="test">{{ busy && feedbackAction === 'test' ? '正在测试…' : '测试连接' }}</button>
              <button class="primary-button" :disabled="busy">{{ busy && feedbackAction === 'save' ? '正在保存…' : '保存插件' }}</button>
              <button v-if="savedId" type="button" class="secondary-button" :disabled="busy" @click="emit('select', savedId)">在本会话启用</button>
            </div>
            <p v-if="message && feedbackAction !== 'load'" :role="failed ? 'alert' : 'status'" :class="{ 'inline-error': failed }">
              {{ { test: '测试连接', save: '保存插件', remove: '删除插件' }[feedbackAction] }}：{{ message }}
            </p>
            <ul v-if="tools.length" class="discovered-tools"><li v-for="tool in tools" :key="tool"><code>{{ tool }}</code></li></ul>
          </form>
        </div>
        <p v-if="busy && (feedbackAction === 'load' || feedbackAction === 'remove')" role="status" class="muted-copy">处理中…</p>
        <p v-if="message && feedbackAction === 'load'" role="alert" class="inline-error">{{ message }}</p>
      </div>
    </dialog>
  </Teleport>
</template>
