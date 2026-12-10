<!--
作者：AGI|林溪
时间：2026-12-09
描述：模型配置对话框，支持连通测试、保存当前配置和管理配置档案。
-->
<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import type { ModelConfigInput, ModelProfile, ModelState } from '../types'

const props = defineProps<{
  open: boolean
  modelState: ModelState | null
}>()

const emit = defineEmits<{
  close: []
  save: [config: ModelConfigInput]
  test: [config: ModelConfigInput, profileId?: string]
  saveProfile: [name: string, config: ModelConfigInput, use: boolean, id?: string]
  activateProfile: [id: string]
  deleteProfile: [id: string]
}>()

const form = reactive<ModelConfigInput>({
  baseUrl: '',
  endpoint: '/chat/completions',
  apiKey: '',
  model: 'mock',
  reasoningEffort: '',
})
const profileName = ref('')
const editingProfile = ref('')
const testing = ref(false)
const testResult = ref('')
const dialog = ref<HTMLDialogElement | null>(null)

// 原生模态负责键盘焦点约束，关闭后焦点回到设置齿轮。
watch(() => props.open, (open) => {
  if (open) dialog.value?.showModal()
  else dialog.value?.close()
})

// 后端不会返回 API Key，因此打开弹窗时始终保留为空，避免误导用户。
watch(
  () => [props.open, props.modelState] as const,
  ([open, state]) => {
    if (!open || !state) return
    editingProfile.value = ''
    profileName.value = ''
    form.baseUrl = state.baseUrl || ''
    form.endpoint = state.endpoint || '/chat/completions'
    form.apiKey = ''
    form.model = state.model || 'mock'
    form.reasoningEffort = state.reasoningEffort || ''
    testResult.value = ''
  },
  { immediate: true },
)

// 读出档案可公开的字段，密钥留空时保留后端现有值。
function editProfile(profile: ModelProfile): void {
  editingProfile.value = profile.id
  profileName.value = profile.name
  form.baseUrl = profile.base_url || ''
  form.endpoint = profile.endpoint || '/chat/completions'
  form.model = profile.model || 'mock'
  form.reasoningEffort = profile.reasoning_effort || ''
  form.apiKey = ''
}

async function testConnection(): Promise<void> {
  testing.value = true
  testResult.value = ''
  emit('test', { ...form }, editingProfile.value || undefined)
}

// App 完成异步测试后通过该公开方法更新结果。
function showTestResult(message: string): void {
  testing.value = false
  testResult.value = message
}

defineExpose({ showTestResult })
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal model-dialog" aria-labelledby="model-dialog-title"
      @click.self="emit('close')" @cancel.prevent="emit('close')">
      <header class="modal-header">
        <h2 id="model-dialog-title">模型配置</h2>
        <button type="button" class="icon-button" aria-label="关闭模型配置" autofocus @click="emit('close')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>

      <div class="modal-body">
        <div class="form-grid">
          <label><span>Base URL</span><input v-model="form.baseUrl" type="url" placeholder="https://api.example.com/v1" /></label>
          <label><span>Endpoint</span><input v-model="form.endpoint" type="text" placeholder="/chat/completions" /></label>
          <label><span>模型名称</span><input v-model="form.model" type="text" placeholder="model-name 或 mock" /></label>
          <label><span>Reasoning Effort</span><input v-model="form.reasoningEffort" type="text" placeholder="可选，例如 high" /></label>
          <label class="full-span"><span>API Key</span><input v-model="form.apiKey" type="password" autocomplete="new-password" placeholder="留空则不覆盖后端已有 Key" /></label>
        </div>
        <p class="helper-copy">未配置 URL、Key，或模型名为 mock 时，后端自动使用教学 Mock 模型。</p>

        <div class="modal-actions">
          <button type="button" class="secondary-button" :disabled="testing" @click="testConnection">{{ testing ? '测试中…' : '测试连接' }}</button>
          <button type="button" class="primary-button" @click="emit('save', { ...form })">保存当前配置</button>
        </div>
        <p v-if="testResult" class="test-result" role="status">{{ testResult }}</p>

        <section class="profile-section">
          <div class="profile-create">
            <label><span>档案名称</span><input v-model="profileName" type="text" placeholder="例如：开发环境" /></label>
            <button type="button" class="secondary-button" :disabled="!profileName.trim()"
              @click="emit('saveProfile', profileName.trim(), { ...form }, editingProfile === modelState?.activeId && !!editingProfile, editingProfile || undefined)">
              {{ editingProfile ? '更新档案' : '保存档案' }}
            </button>
          </div>
          <div v-if="modelState?.profiles.length" class="profile-list">
            <article v-for="profile in modelState.profiles" :key="profile.id" :class="{ active: profile.id === modelState.activeId }">
              <div><strong>{{ profile.name }}</strong><span>{{ profile.model || 'mock' }}</span></div>
              <div class="profile-actions">
                <button type="button" class="text-button" @click="editProfile(profile)">编辑</button>
                <button type="button" class="text-button" @click="emit('activateProfile', profile.id)">启用</button>
                <button type="button" class="text-button danger-text" @click="emit('deleteProfile', profile.id)">删除</button>
              </div>
            </article>
          </div>
        </section>
      </div>
    </dialog>
  </Teleport>
</template>

