<!--
作者：AGI|林溪
时间：2026-12-10
描述：在助手消息内展示本轮工具调用及审批过程。
-->
<script setup lang="ts">
import { computed } from 'vue'
import type { TraceEvent } from '../types'
import { collectToolRuns } from '../utils/toolRuns'
import ToolRunCard from './ToolRunCard.vue'

const props = defineProps<{ trace: TraceEvent[]; streaming: boolean }>()
const runs = computed(() => collectToolRuns(props.trace, props.streaming))
</script>

<template>
  <section v-if="runs.length" class="message-activity" aria-label="本轮执行">
    <ToolRunCard v-for="run in runs" :key="run.id" :run="run" />
  </section>
</template>
