<!--
作者：AGI|林溪
时间：2026-12-10
描述：在助手消息内展示本轮工具调用及审批过程。
-->
<script setup lang="ts">
import { computed } from 'vue'
import type { TraceEvent } from '../types'
import { collectToolRuns, toolRunFailed } from '../utils/toolRuns'
import ToolRunCard from './ToolRunCard.vue'

const props = defineProps<{ trace: TraceEvent[]; streaming: boolean }>()
const runs = computed(() => collectToolRuns(props.trace, props.streaming))
const status = computed(() => {
  const failed = runs.value.filter(toolRunFailed).length
  const waiting = runs.value.filter((run) => run.status === '等待审批').length
  const skipped = runs.value.filter((run) => run.status === '未执行').length
  return [
    failed ? `${failed} 次失败` : '',
    waiting ? `${waiting} 次待审批` : '',
    skipped ? `${skipped} 次未执行` : '',
    props.streaming && !waiting ? '执行中' : '',
  ].filter(Boolean).join('，')
})
</script>

<template>
  <details v-if="runs.length" class="message-activity">
    <summary>
      <strong>本轮执行</strong>
      <span>{{ runs.length }} 次工具调用<span v-if="status">，{{ status }}</span></span>
    </summary>
    <div class="message-activity-runs">
      <ToolRunCard v-for="run in runs" :key="run.id" :run="run" />
    </div>
  </details>
</template>
