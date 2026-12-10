<!--
作者：AGI|林溪
时间：2026-12-09
描述：从输入框搜索和选择当前会话可用的插件。
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PluginSummary } from '../types'

const props = defineProps<{
  plugins: PluginSummary[]
  selected: string[]
  status: 'loading' | 'ready' | 'failed'
  open: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ change: [ids: string[]]; toggle: []; manage: []; retry: [] }>()
const search = ref('')
const visible = computed(() => {
  const query = search.value.trim().toLowerCase()
  return props.plugins.filter((plugin) => `${plugin.label} ${plugin.id}`.toLowerCase().includes(query))
})

// 每个会话的选择单独提交，减少多选时的隐式变更。
function toggle(id: string): void {
  const selected = props.selected.includes(id)
  emit('change', selected ? props.selected.filter((item) => item !== id) : [...props.selected, id])
}
</script>

<template>
  <div class="plugin-picker">
    <button class="composer-pill plugin-pill" type="button" title="插件" :aria-expanded="open" aria-controls="session-plugin-options"
      :aria-label="selected.length ? `插件，已选 ${selected.length} 个` : '插件'" @click="emit('toggle')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v5m6-5v5M7 8h10v3a5 5 0 0 1-10 0V8Zm5 8v5"/></svg>
      <span class="plugin-count" aria-hidden="true">{{ selected.length ? `插件，已选 ${selected.length}` : '插件' }}</span>
    </button>
    <section v-show="open" id="session-plugin-options" class="composer-popover plugin-popover" aria-label="会话插件">
      <header><strong>本会话插件</strong><button v-if="status === 'ready'" type="button" class="text-button" @click="emit('manage')">管理插件</button></header>
      <p v-if="status === 'loading'" class="muted-copy" role="status">正在加载插件列表…</p>
      <div v-else-if="status === 'failed'">
        <p class="muted-copy" role="status">插件列表暂时加载失败，你仍可以直接聊天。</p>
        <button type="button" class="text-button" @click="emit('retry')">重新加载插件</button>
      </div>
      <input v-if="status === 'ready'" v-model="search" type="search" aria-label="搜索插件" placeholder="搜索插件" />
      <div v-if="status === 'ready'" class="plugin-options">
        <label v-for="plugin in visible" :key="plugin.id">
          <input type="checkbox" :checked="selected.includes(plugin.id)"
            :disabled="disabled || (selected.length >= 6 && !selected.includes(plugin.id))" @change="toggle(plugin.id)" />
          <span><strong>{{ plugin.label }}</strong><small>{{ plugin.transport === 'http' ? '远程 MCP' : '本地 MCP' }}{{ selected.includes(plugin.id) ? ' · 本会话已选' : '' }}</small></span>
          <small class="plugin-option-status" :data-state="plugin.status">{{ { ready: '连接通过', failed: '连接失败', unchecked: '未测试' }[plugin.status] }}</small>
        </label>
        <p v-if="!visible.length" class="muted-copy">{{ plugins.length ? '没有匹配的插件。' : '还没有配置插件。' }}</p>
      </div>
    </section>
  </div>
</template>
