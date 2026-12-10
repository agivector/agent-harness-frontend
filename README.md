# Agent Harness Frontend

[English](README.en.md)

> 作者：AGI|林溪  
> 时间：2026-12-09  
> 描述：可独立部署的 Vue 3 Agent 可观察工作台。

## 项目作用

Agent Harness 是一个可编排、可观测的智能体工作台。本项目提供 Vue 3 界面，配套的 `agent-harness-backend` 提供 Python 运行时。两个项目独立构建与部署，前端通过 `VITE_API_BASE_URL` 调用后端。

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

产品迭代历史位于配套后端项目的 `docs/changelog.md`。

## 许可证

本项目采用 [MIT 许可证](LICENSE)。

