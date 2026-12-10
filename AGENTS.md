# Agent Harness Frontend

<!--
作者：AGI|林溪
时间：2026-12-10
描述：前端页面与组件改动的项目入口。
-->

- 修改 Vue 页面、交互或组件前，阅读 [前端 UI 规范](docs/ui-guidelines.md)。
- 优先复用 `src/components/` 中的现有 Vue 组件。需要新交互时，按规范查找对应的 AffectUI 参考，并复用 `src/styles.css` 的设计变量。
- 在页面使用入口验证修改涉及的状态、窄屏布局和键盘操作。前端代码改动后运行 `npm run build`。
