<!--
作者：AGI|林溪
时间：2026-12-09
描述：展示助手格式化回复并复制对应代码块的纯文本。
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import 'highlight.js/styles/github-dark.css'
import { renderMarkdown } from '../utils/markdown'

const props = defineProps<{ content: string }>()
const rendered = computed(() => renderMarkdown(props.content))
const copyStatus = ref('')
const copyFailed = ref(false)

// 定位被点击的代码块并复制纯文本，失败时提示可手动选择。
async function copyCode(event: MouseEvent): Promise<void> {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-copy-code]')
  const code = button?.closest('.message-code')?.querySelector('code')?.textContent
  if (!button || code == null) return

  copyStatus.value = ''
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(code)
    button.textContent = '已复制'
    copyStatus.value = '代码已复制到剪贴板。'
  } catch {
    copyFailed.value = true
    copyStatus.value = '无法访问剪贴板，可以选中代码后手动复制。'
  }
}
</script>

<template>
  <div class="message-markdown" @click="copyCode" v-html="rendered"></div>
  <p class="message-copy-status" :class="{ 'sr-only': !copyFailed }" role="status">{{ copyStatus }}</p>
</template>
