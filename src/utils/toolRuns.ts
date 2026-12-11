/**
 * 作者：AGI|林溪
 * 时间：2026-12-10
 * 描述：将执行轨迹转换为对话与观测面板共用的工具状态。
 */

import type { TraceEvent } from '../types'

export type ToolRun = {
  id: string
  name: string
  status: '待执行' | '等待审批' | '执行中' | '已返回' | '未执行' | '已结束'
  args?: Record<string, unknown>
  result?: string
  approval?: string
}

// 工具错误仍通过结果文本返回，摘要和单条卡片使用相同的判断。
export function toolRunFailed(run: ToolRun): boolean {
  return run.status === '已返回'
    && /^(错误[:：]|工具执行失败[:：]|命令失败，退出码|\[MCP 错误\]|远程 MCP 工具调用失败。$)/.test(run.result ?? '')
}

// 按调用编号归并计划、审批、执行和返回事件。
export function collectToolRuns(trace: TraceEvent[], streaming: boolean): ToolRun[] {
  const runs = new Map<string, ToolRun>()
  for (const { kind, detail, data } of trace) {
    if (!data?.toolId || !data.tool) continue
    const id = data.toolId
    if (kind === 'tool_plan') {
      runs.set(id, { id, name: data.tool, status: '待执行', args: data.args })
    }
    const run = runs.get(id)
    if (!run) continue
    if (kind === 'approval_wait') run.status = '等待审批'
    if (kind === 'approval_result') run.approval = detail
    if (kind === 'tool_call') run.status = '执行中'
    if (kind === 'tool_result') {
      run.status = run.status === '执行中' ? '已返回' : '未执行'
      run.result = data.observation
    }
  }
  return [...runs.values()].map((run) =>
    !streaming && run.result === undefined ? { ...run, status: '已结束' } : run,
  )
}
