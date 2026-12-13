[English](README.en.md)　·　[本地启动](#本地启动)　·　[Python 运行时](https://github.com/agivector/agent-harness-backend)　·　[观测实战](https://github.com/agivector/agent-harness-backend/blob/main/docs/langfuse.md)　·　[MIT](LICENSE)

![Agent Harness Vue 工作台 · AgentScope 调研中的工具调用、回答和执行观测](docs/images/workbench.png)

**Agent Harness** 是一个 Vue 3 智能体工作台。你可以边看流式回复，边展开工具卡检查参数和结果，遇到需要授权的操作时直接在会话里审批。

## 跟着一次调研看工作台

**「AgentScope 2.0 进展如何？」** 截图中间是这次调研的回答，右侧按顺序列出 GitHub、PyPI 和获取时间等工具调用。想核对某个版本号的出处，可以展开对应的「读取网页」卡片，查看工具实际返回了什么。图中的版本信息仅代表当次模型回答。

| 想确认什么 | 在工作台里看哪里 | 对应源码 |
| --- | --- | --- |
| 回答和生成的文件在哪里？ | 在会话中阅读流式回复，打开 HTML 预览 | [ChatWorkspace.vue](src/components/ChatWorkspace.vue) |
| 工具收到了什么参数？ | 展开工具卡，对照输入和返回结果 | [ToolRunCard.vue](src/components/ToolRunCard.vue) |
| 操作需要我同意吗？ | 在审批卡里允许或拒绝本次请求 | [ApprovalCard.vue](src/components/ApprovalCard.vue) |
| 这一轮执行了哪些步骤？ | 打开「观测」，切换执行过程、工具、对话用量和会话状态 | [InspectorPanel.vue](src/components/InspectorPanel.vue) |

工作台通过 `VITE_API_BASE_URL` 连接独立部署的 [Python 后端](https://github.com/agivector/agent-harness-backend)。想了解每次模型调用耗时多久、用了多少 Token，可以对照[同一任务的 Langfuse 截图](https://github.com/agivector/agent-harness-backend/blob/main/docs/images/langfuse-trace.png)。

## 产品能力

- 流式回复、停止生成、会话重命名、Markdown、代码高亮及复制。
- 模型连通测试、配置档案和推理强度控制。模型设置位于侧栏齿轮。
- 从输入框选择 MCP 插件，按会话恢复选择。插件管理支持表单、JSON 与 HTTP Headers。
- 在对话和观测面板查看工具调用、审批结果、上下文用量、记忆和待办。
- 在对话中预览 Agent 生成的 HTML，或在新标签页打开。

## 分层结构

```text
src/
├── components/       展示层：页面区块和交互控件
├── composables/      应用层：跨组件业务流程和状态编排
├── services/         基础设施层：HTTP 与 SSE 协议适配
├── types.ts          契约层：前后端交互类型
├── App.vue           组合根：装配三栏工作台
└── main.ts           启动入口
```

设计模式：

- Facade：`useAgent()` 给页面提供统一业务入口。
- Adapter：`ApiClient` 隔离 Fetch、URL 和 SSE 分片协议。
- Observer：SSE 每个事件通过回调通知应用层更新状态。
- 展示组件主要通过 props 和 emits 协作，插件编辑器通过 `ApiClient` 加载和保存配置。

新增或调整界面时查阅 [前端 UI 规范](docs/ui-guidelines.md)。

## 本地启动

需要 Node.js 22，项目通过 `.nvmrc` 选定 22.22.2。先按配套后端项目的 README 启动 Python 服务，再到本项目目录运行以下命令。已安装 Node.js 22.22.2 的环境可直接从复制配置文件开始。

```bash
nvm use
cp .env.example .env
npm ci
npm run dev
```

打开 [工作台](http://127.0.0.1:5173/)。默认后端地址是 `http://127.0.0.1:8090`。使用 Mock 模型时，可发送「请计算 17 * 23」，展开工具活动查看结果 `391`。要体验 MCP，在输入框打开「插件」，勾选「回显示例」，再发送「MCP 回显：你好」。

## 构建验证

```bash
npm run typecheck
npm run build
```

## Docker 独立部署

前端 API 地址会在构建时写入静态资源：

```bash
docker build \
  --build-arg VITE_API_BASE_URL=https://api.example.com \
  -t agent-harness-frontend .

docker run --rm -p 8080:80 agent-harness-frontend
```

后端 `CORS_ORIGINS` 需要包含完整的前端 Origin，例如 `https://app.example.com`。构建时的 API 地址需要能被用户浏览器访问，因为请求由浏览器发起。HTTPS 页面应配置 HTTPS 后端地址。

查看配套后端的[产品迭代历史](https://github.com/agivector/agent-harness-backend/blob/main/docs/changelog.md)。

## 许可证

本项目采用 [MIT 许可证](LICENSE)。

维护者 **AGI|林溪**
