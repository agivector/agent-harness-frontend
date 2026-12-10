<!--
作者：AGI|林溪
时间：2026-12-10
描述：展示最近对话的输入用量，并标出自动整理历史的回合。
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ContextTimelineEntry } from '../types'

const props = defineProps<{ timeline: ContextTimelineEntry[] }>()
const selectedTurn = ref<number | null>(null)
const recent = computed(() => props.timeline.slice(-24))
const latest = computed(() => recent.value[recent.value.length - 1])
const selected = computed(() => recent.value.find((entry) => entry.turn === selectedTurn.value) ?? latest.value)
const compactNumber = new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 })
const maximum = computed(() => Math.ceil(Math.max(1, ...recent.value.map((entry) => entry.tokens)) / 200) * 200)
const ticks = computed(() => [maximum.value, maximum.value / 2, 0])
const hasCompaction = computed(() => recent.value.some((entry) => entry.compacted))

// 横轴按回合排列，纵轴从零起算以便比较各轮用量。
const points = computed(() => recent.value.map((entry, index) => ({
  ...entry,
  x: 54 + index * 252 / Math.max(1, recent.value.length - 1),
  y: 104 - entry.tokens * 88 / maximum.value,
})))
</script>

<template>
  <section class="context-trend">
    <h3>每轮对话用量</h3>
    <p v-if="!selected" class="empty-copy">发送一条消息，等 Agent 回复后，这里就会显示这一轮的估算用量。</p>
    <template v-else>
      <p v-if="recent.length > 1" class="muted-copy">每个点代表一轮对话。点越高，这一轮交给模型处理的内容越多。</p>
      <svg v-if="recent.length > 1" class="context-chart" viewBox="0 0 320 127" role="img" aria-label="各轮估算 Token 用量折线图">
        <g v-for="(tick, index) in ticks" :key="tick" :transform="`translate(0 ${16 + index * 44})`">
          <text x="46" y="4" text-anchor="end">{{ tick < 10000 ? tick.toLocaleString('zh-CN') : compactNumber.format(tick) }}</text>
          <path class="context-chart-grid" d="M54 0H306" />
        </g>
        <polyline class="context-chart-line" :points="points.map(({ x, y }) => `${x},${y}`).join(' ')" />
        <g v-for="point in points" :key="point.turn" :transform="`translate(${point.x} ${point.y})`">
          <title>第 {{ point.turn }} 轮，约 {{ point.tokens.toLocaleString('zh-CN') }} Token{{ point.compacted ? '，轮后整理历史' : '' }}</title>
          <circle v-if="selected.turn === point.turn" class="context-chart-selection" r="7" />
          <path v-if="point.compacted" class="context-chart-compact" d="M0-4.5 4.5 0 0 4.5-4.5 0Z" />
          <circle v-else class="context-chart-point" r="3.3" />
        </g>
        <text x="54" y="122">第 {{ recent[0].turn }} 轮</text>
        <text x="306" y="122" text-anchor="end">第 {{ latest?.turn }} 轮</text>
      </svg>
      <p v-if="recent.length === 1" class="muted-copy">再完成一轮对话，就可以比较用量变化。</p>
      <p v-else-if="hasCompaction" class="trend-legend"><span aria-hidden="true">◆</span> 本轮结束后整理了聊天历史</p>
      <label v-if="recent.length > 1" class="trend-picker">
        <span>查看回合</span>
        <select :value="selected.turn" @change="selectedTurn = Number(($event.target as HTMLSelectElement).value)">
          <option v-for="entry in recent" :key="entry.turn" :value="entry.turn">第 {{ entry.turn }} 轮</option>
        </select>
      </label>
      <div class="trend-reading" aria-live="polite">
        <strong>第 {{ selected.turn }} 轮 · 约 {{ selected.tokens.toLocaleString('zh-CN') }} Token</strong>
        <span v-if="selected.messages">{{ selected.messages }} 条消息参与本轮对话</span>
        <span v-if="selected.compacted">本轮结束后已整理历史，下一轮开始使用整理后的记录。</span>
      </div>
    </template>
  </section>
</template>
