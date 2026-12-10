<!--
作者：AGI|林溪
时间：2026-12-10
描述：编辑会话名称，并在保存失败时保留输入和错误信息。
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue'

const props = defineProps<{ title: string; saving: boolean; error: string }>()
const emit = defineEmits<{ save: [title: string]; close: [] }>()
const draft = ref(props.title)
const dialog = ref<HTMLDialogElement | null>(null)
const field = ref<HTMLInputElement | null>(null)

onMounted(() => {
  dialog.value?.showModal()
  field.value?.select()
})

// 保存期间保持窗口可见，避免丢失失败提示。
function cancel(): void {
  if (!props.saving) dialog.value?.close()
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal rename-dialog" aria-labelledby="rename-dialog-title"
      @close="emit('close')" @cancel.prevent="cancel" @click.self="cancel">
      <form class="modal-body rename-form" @submit.prevent="emit('save', draft.trim())">
        <h2 id="rename-dialog-title">重命名会话</h2>
        <label for="session-name">会话名称</label>
        <input id="session-name" ref="field" v-model="draft" type="text" maxlength="80" required autofocus :disabled="saving" />
        <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
        <div class="modal-actions">
          <button class="secondary-button" type="button" :disabled="saving" @click="cancel">取消</button>
          <button class="primary-button" type="submit" :disabled="saving || !draft.trim()">{{ saving ? '保存中…' : '保存' }}</button>
        </div>
      </form>
    </dialog>
  </Teleport>
</template>
