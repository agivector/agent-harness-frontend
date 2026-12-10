<!--
作者：AGI|林溪
时间：2026-12-09
描述：将 Agent 轨迹映射为四角色时序图，并提供放大预览和 SVG 导出。
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TraceEvent } from '../types'

const props = defineProps<{ events: TraceEvent[] }>()
const drawing = ref<SVGSVGElement | null>(null)
const preview = ref<HTMLDialogElement | null>(null)
const previewContent = ref<HTMLElement | null>(null)
const lanes = ['用户', 'Host', '模型', '工具']
const positions = [42, 134, 226, 318]
const routes: Record<string, [number, number]> = {
  input: [0, 1], model: [1, 2], model_result: [2, 1],
  tool_call: [1, 3], tool_result: [3, 1], output: [1, 0],
}
const rows = computed(() => props.events.map((event, index) => {
  const [from, to] = routes[event.kind] ?? [1, 1]
  return {
    event,
    from: positions[from],
    to: positions[to],
    top: 66 + index * 38,
    label: event.data?.tool ? `${event.title} · ${event.data.tool}` : event.title,
  }
}))
const drawingHeight = computed(() => 74 + rows.value.length * 38)

// 将当前图形复制到放大窗口，保留原面板里的图形与滚动位置。
function openPreview(): void {
  if (!drawing.value || !preview.value || !previewContent.value) return
  previewContent.value.replaceChildren(drawing.value.cloneNode(true))
  preview.value.showModal()
}

// 以独立 SVG 保存当前图形，颜色和标签由图形自行携带。
function downloadSvg(): void {
  if (!drawing.value) return
  const svg = new XMLSerializer().serializeToString(drawing.value)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'agent-execution.svg'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <section class="sequence-card" aria-label="执行时序图">
    <div class="panel-heading">
      <h3>执行时序</h3>
      <div class="sequence-actions">
        <button type="button" class="text-button" @click="openPreview">放大</button>
        <button type="button" class="text-button" @click="downloadSvg">导出 SVG</button>
      </div>
    </div>
    <dialog ref="preview" class="modal sequence-dialog" aria-label="执行时序图预览">
      <div class="modal-header">
        <h2>执行时序图</h2>
        <form method="dialog"><button class="secondary-button compact">关闭</button></form>
      </div>
      <div ref="previewContent" class="modal-body"></div>
    </dialog>
    <div class="sequence-viewport">
        <svg
          ref="drawing" xmlns="http://www.w3.org/2000/svg" :viewBox="`0 0 360 ${drawingHeight}`"
          width="360" :height="drawingHeight" role="img" aria-label="用户、Host、模型和工具的执行时序"
        >
          <rect width="360" :height="drawingHeight" fill="#ffffff" stroke="none" />
          <g v-for="(lane, index) in lanes" :key="lane">
            <line :x1="positions[index]" :x2="positions[index]" y1="34" :y2="drawingHeight - 14" stroke="#d5d9e8" stroke-dasharray="3 4" />
            <rect :x="positions[index] - 32" y="7" width="64" height="25" rx="6" fill="#efedff" stroke="none" />
            <text :x="positions[index]" y="24" text-anchor="middle" fill="#4137b4" stroke="none" font-size="12" font-family="system-ui">{{ lane }}</text>
          </g>
          <g v-for="(row, index) in rows" :key="index">
            <title>{{ row.label }} · {{ row.event.detail }}</title>
            <template v-if="row.from !== row.to">
              <line :x1="row.from" :x2="row.to" :y1="row.top" :y2="row.top" stroke="#5046d2" :stroke-dasharray="row.from > row.to ? '5 3' : undefined" />
              <path :d="`M ${row.to + (row.from < row.to ? -6 : 6)} ${row.top - 4} L ${row.to} ${row.top} L ${row.to + (row.from < row.to ? -6 : 6)} ${row.top + 4}`" stroke="#5046d2" fill="none" />
            </template>
            <circle v-else :cx="row.from" :cy="row.top" r="3" fill="#5046d2" stroke="none" />
            <text
              :x="row.from === row.to ? row.from + 8 : (row.from + row.to) / 2"
              :y="row.top - 8" :text-anchor="row.from === row.to ? 'start' : 'middle'"
              fill="#30374e" stroke="none" font-size="10.5" font-family="system-ui"
            >{{ row.label.length > 26 ? row.label.slice(0, 25) + '…' : row.label }}</text>
          </g>
        </svg>
    </div>
  </section>
</template>
