<!--
作者：AGI|林溪
时间：2026-12-10
描述：显示已生成的 HTML 文件，支持在对话中预览或在新标签页打开。
-->
<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ path: string; url: string }>()

const dialog = ref<HTMLDialogElement | null>(null)
const previewOpen = ref(false)

// 只在打开预览后加载文档，关闭时释放文档。
function openPreview(): void {
  dialog.value?.showModal()
  previewOpen.value = true
}
</script>

<template>
  <article class="html-artifact">
    <svg class="html-artifact-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M3 12h18m-9-9a14 14 0 0 1 0 18m0-18a14 14 0 0 0 0 18" />
    </svg>
    <div class="html-artifact-info">
      <strong>{{ path }}</strong>
      <span>HTML 文件</span>
    </div>
    <div class="html-artifact-actions">
      <button type="button" class="secondary-button compact" aria-haspopup="dialog" @click="openPreview">预览</button>
      <a :href="url" class="secondary-button compact" target="_blank" rel="noopener noreferrer">新标签页</a>
    </div>
  </article>

  <Teleport to="body">
    <dialog ref="dialog" class="modal html-preview-dialog" :aria-label="`预览 ${path}`"
      @close="previewOpen = false" @click.self="dialog?.close()">
      <header class="modal-header">
        <h2>{{ path }}</h2>
        <button type="button" class="icon-button" aria-label="关闭预览" autofocus @click="dialog?.close()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <iframe v-if="previewOpen" :src="url" :title="path" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>
    </dialog>
  </Teleport>
</template>
