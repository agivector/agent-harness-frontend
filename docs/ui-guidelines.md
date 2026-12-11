# Agent Harness 前端 UI 规范

<!--
作者：AGI|林溪
时间：2026-12-10
描述：记录 AffectUI 的组件选型、Vue 实现边界和交互验收方式。
-->

## 组件选型

先查 `src/components/` 中是否有可复用组件。新增交互优先参考 AffectUI 免费区中用途相同的组件，使用 Vue 3 实现，沿用工作台的暖白背景、深墨文字与铜色强调。AffectUI 的官方组件以 React 19 的 `.tsx` 形式交付，可浏览其预览和源码了解交互。 [AffectUI 组件目录](https://www.affectui.com/components) · [官方安装说明](https://github.com/flohoeller/affectui#install)

| 场景 | 选型 | Agent Harness 中的用法 |
| --- | --- | --- |
| 工具调用 | [Tool Call Card](https://www.affectui.com/components/tool-call-card) | **已复用**。对话与观测使用 [ToolRunCard.vue](../src/components/ToolRunCard.vue)，对话按轮次收起工具调用，摘要显示次数、失败和待审批状态。展开后复用单条工具卡，查看或复制原始信息。 |
| 插件选择 | [Popover](https://www.affectui.com/components/popover) · [Checkbox](https://www.affectui.com/components/checkbox) | 保留搜索和多选，已选数量留在触发按钮上。将单个插件的连接状态与当前会话的选中状态分别标明。 |
| 插件和模型配置 | [Dialog](https://www.affectui.com/components/dialog) · [Form Field](https://www.affectui.com/components/form-field) · [Segmented Control](https://www.affectui.com/components/segmented-control) | 统一弹窗、字段说明和反馈方式。区分「测试连接」「保存配置」「用于当前会话」三个动作。 |
| 执行过程和工具切换 | [Segmented Control](https://www.affectui.com/components/segmented-control) · 已有 Tool Run Card | 执行过程先显示用户能快速理解的关键节点，时序图及事件明细可展开。观测面板使用 InspectorPanel.vue 的 Tabs，支持左右方向键、Home 和 End，表单与 JSON 模式可参考分段控制的外观。 |
| 人工审批 | [Decision Inbox](https://www.affectui.com/components/decision-inbox) | 显示具体操作、请求原因和授权范围。最常用的是一次性授权，持久授权用单独动作说明影响。 |
| 生成反馈、起始页 | [Thinking Loader](https://www.affectui.com/components/thinking-loader) · [Empty State](https://www.affectui.com/components/empty-state) | 根据实际事件切换等待、执行中和完成状态。空状态给出一项可开始的动作。 |
| 会话和消息操作 | [Dropdown Menu](https://www.affectui.com/components/dropdown-menu) · [Message Actions](https://www.affectui.com/components/message-actions) | 将次要操作归到所属会话或消息。危险操作在所属菜单中清楚说明作用范围。窄屏会话菜单在 SessionSidebar.vue 中实现，分别标明当前会话与全部会话。 |

后续按需求启用参考组件。涉及引用或改编 AffectUI 的 MIT 源码时，保留其版权与许可文本，并在对应组件中注明来源。采用 Pro 组件前先核对其授权。 [AffectUI 许可证](https://github.com/flohoeller/affectui/blob/main/LICENSE)

## 视觉与交互

- 颜色、圆角与背景优先复用 [styles.css](../src/styles.css) 的语义变量，例如 `--surface`、`--text-muted`、`--accent`、`--border` 和 `--radius-md`。同类状态的文字和颜色一致。
- 摘要先说用户能看懂的动作和对象，例如「新增待办 · 整理资料」。原始工具名、JSON 参数和长结果进入可展开明细。
- 图标按钮提供可访问名称，陌生图标同时提供可见文字或提示。常用触控入口目标为 44×44 像素，键盘焦点清晰可见。
- 按原生控件语义实现。弹窗支持 Esc 关闭并还原焦点，Tabs 支持方向键切换并关联面板。交互反馈同时用文字表达。
- 生成、加载、失败、完成和空状态来自实际事件或数据。失败提示指出问题并给出可执行的下一步。时长和用量引用实际统计，估算值标明口径。

## Vue 落地与验收

展示组件接收 props 并发出用户动作。页面继续使用现有会话状态和接口封装。已有组件承担同一职责时，直接复用并补齐状态。只有出现复用需求时才抽取组件。

交付前使用桌面和 375px 宽度检查主流程。按涉及的交互验证键盘、长内容、空状态、失败恢复等，最后运行 `npm run build`。新增或替换一种可复用组件时，同步更新上面的选型表。
