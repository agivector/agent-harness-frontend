# Agent Harness Frontend

[简体中文](README.md)

Agent Harness is a workbench for orchestrating and observing agents. This project provides the Vue 3 interface. Its companion project, `agent-harness-backend`, provides the Python runtime. Both projects build and deploy independently.

Maintained by **AGI|林溪**, Senior AI Engineer.

## Features

- Streaming chat, stop generation, session renaming, Markdown rendering, syntax highlighting and code copying.
- Model connection checks, saved profiles and reasoning effort settings. Open the gear in the sidebar to configure a model.
- Per-session MCP plugin selection with form and JSON configuration, including HTTP headers.
- Tool activity, approval results, estimated context usage, session memory and to-do lists in the workbench.
- Inline previews and new-tab viewing for HTML files written by the agent.

## Quick start

Start the Python backend using the companion project's README. In this directory, use Node.js 22. The `.nvmrc` file selects 22.22.2. If Node.js 22.22.2 is already active, start with the configuration copy.

```bash
nvm use
cp .env.example .env
npm ci
npm run dev
```

Open [the workbench](http://127.0.0.1:5173/). The API defaults to `http://127.0.0.1:8090`. Product controls currently use Chinese labels.

With the backend in Mock mode, send `请计算 17 * 23` and expand the tool activity to see `391`. To try MCP, open **插件** (Plugins), select **回显示例** (Echo demo), and send `MCP 回显：你好`.

## Build and deploy

```bash
npm run typecheck
npm run build
```

The production files are generated in `dist/`. You can serve them with a static web server or build the provided Nginx image.

```bash
docker build \
  --build-arg VITE_API_BASE_URL=https://api.example.com \
  -t agent-harness-frontend .
docker run --rm -p 8080:80 agent-harness-frontend
```

Set `VITE_API_BASE_URL` at build time to an address reachable by the user's browser. Add the frontend's full origin, such as `https://app.example.com`, to the backend's `CORS_ORIGINS`. Use an HTTPS API URL for an HTTPS frontend. Provider API keys belong in backend configuration.

## Project layout

Vue components render the workspace, `useAgent` coordinates session state, and `ApiClient` handles HTTP and SSE. See the [architecture notes in Chinese](docs/architecture.md) for the data flow. The product changelog lives in `docs/changelog.md` in the companion backend project.

See the [frontend UI guidelines in Chinese](docs/ui-guidelines.md) for Vue reuse and AffectUI references.

## License

Released under the [MIT License](LICENSE).
