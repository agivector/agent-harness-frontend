<!--
作者：AGI|林溪
时间：2026-12-09
描述：危险工具人工审批卡片，明确展示命令、原因和三种决策。
-->
<script setup lang="ts">
import type { ApprovalEvent } from '../types'

defineProps<{ approval: ApprovalEvent }>()
const emit = defineEmits<{ decide: [allow: boolean, trust: boolean] }>()
</script>

<template>
  <section class="approval-card" aria-live="assertive">
    <div class="approval-heading">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.8 19h18.4L12 3Z" /><path d="M12 9v4m0 3h.01" /></svg>
      <div>
        <strong>需要人工审批</strong>
        <p>{{ approval.reason }}</p>
      </div>
    </div>
    <dl class="approval-details">
      <div><dt>工具</dt><dd>{{ approval.tool }}</dd></div>
      <div><dt>参数</dt><dd><code>{{ JSON.stringify(approval.args, null, 2) }}</code></dd></div>
    </dl>
    <div class="approval-actions">
      <button type="button" class="danger-button" @click="emit('decide', false, false)">拒绝</button>
      <button type="button" class="secondary-button" @click="emit('decide', true, false)">仅本次允许</button>
      <button type="button" class="primary-button" @click="emit('decide', true, true)">本会话信任</button>
    </div>
  </section>
</template>

