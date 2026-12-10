# Agent Harness Frontend 架构说明

- 作者：AGI|林溪
- 时间：2026-12-09
- 描述：面向初学者说明前端分层、依赖方向和设计模式。

## 1. 依赖方向

```text
Vue Components
      ↓ props / emits
useAgent 应用服务
      ↓ 语义化方法
ApiClient 协议适配器
      ↓ HTTP / SSE
Python Backend
```

组件不知道接口地址，`ApiClient` 也不知道页面布局。这样修改样式不会影响网络层，替换后端地址也不需要修改组件。

## 2. 一次对话如何流动

1. `ChatWorkspace` 发出 `send` 事件。
2. `App.vue` 把事件交给 `useAgent.sendMessage()`。
3. `useAgent` 先把用户消息和空的助手消息放到页面。
4. `ApiClient.streamChat()` 发起 Fetch，并按 SSE 空行拆分事件。
5. `delta` 追加文本，`trace` 和 `tool` 更新右侧观测面板。
6. `approval` 显示审批卡片，用户决策通过独立 HTTP 请求返回后端。
7. `done` 用最终答案和完整状态收口，避免页面与后端状态不一致。

## 3. 为什么不把代码都写进 App.vue

`App.vue` 只负责装配组件。如果把请求、SSE 解析、表单和全部样式都写进去，初学者很难判断一段代码属于“界面”“业务流程”还是“协议”。按职责拆开后，可以从 `App.vue` 开始，逐层向下阅读。

