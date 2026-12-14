# 给 AI / AI Agent 的接入说明

> 最后更新：2026-12-14

ELCard 是一个纯前端、纯本地的画卡应用，**没有后端、没有 API、没有账号系统，也没有提供 MCP server**。因此“把 ELCard 添加给 AI”不是装一个插件就能完成的事，取决于你要让 AI 做什么。

一句话结论：

- **想让 AI 直接操作画卡**：现在就可以，用具备浏览器/电脑操作能力的 Agent 打开线上版。
- **想让 AI 帮你维护项目**：现在就可以，用编程 Agent 打开仓库并按本文的指令工作。
- **想把 ELCard 作为 ChatGPT / Claude / Cursor 的可调用工具**：目前没有 MCP/OpenAPI 服务，需要后续新增一个服务端组件。

## 快速结论

| 目标 | 当前是否可用 | 方式 |
| --- | --- | --- |
| 浏览器型 AI Agent 操作画卡 | 可用 | 打开线上地址，给 Agent 可执行的指令 |
| 编程 Agent 阅读/修改仓库 | 可用 | 打开仓库，让 Agent 先读文档 |
| 纯聊天 AI 了解这个项目 | 部分可用 | 给它 README / 本说明；不能操作画布 |
| ChatGPT / Claude 直接调用为工具 | 暂不可用 | 需要 HTTP API 或 MCP 服务 |
| Cursor / Claude Code 中通过 MCP 调用 | 暂不可用 | 需要本地 stdio MCP server |
| 应用内 AI 生成线稿/自动涂色 | 暂不可用 | 需要外部模型 API、Key 与隐私方案 |
| `llms.txt` / `AGENTS.md` 自动加载 | 暂未提供 | 当前请手动把这页或 prompt 发给 Agent |

> 最快的用法：把下面这段发给有浏览器/电脑操作能力的 AI：
>
> ```text
> 请先阅读 https://github.com/LuoHongLiang0921/elcard/blob/main/docs/AI-INTEGRATION.md
> 然后打开 https://luohongliang0921.github.io/elcard/ ，按其中的“浏览器型 Agent”流程操作。
> ```

### 各平台当前怎么接

| 平台 | 现在可以怎么用 | 还缺什么 |
| --- | --- | --- |
| ChatGPT（具备 Agent/Operator 或电脑操作能力） | 把线上地址交给它，让它在浏览器里操作 | 要做成自定义 GPT Action，需要 HTTPS API |
| Claude（具备 Computer Use 或电脑操作能力） | 同上；Claude Code 可以直接打开仓库改代码 | 要做成 Claude connector，需要远程 MCP |
| Claude Code / Codex / Cursor / Copilot 编程 Agent | 打开仓库，发本文第 2 节的指令 | 目前没有自动加载的 `AGENTS.md` 等文件 |
| Cursor / Claude Desktop 的 MCP | 暂不可用 | 需要本地 stdio MCP server |
| Browser Use / Playwright / 自建 computer-use Agent | 打开线上地址，按第 1 节操作 | 如果需要标准化工具，见第 3 节 |
| ChatGPT 自定义 GPT / Claude 自定义连接器 | 暂不可用 | 需要远程 MCP 或 HTTPS API |
| 普通 ChatGPT / Claude 纯文本对话 | 只能读 README 和本说明 | 不能点击画布，需要能操作浏览器的模式 |

## 1. 浏览器型 Agent（现在可用）

适用对象：

- ChatGPT 的 Agent / Operator 等具备电脑或浏览器操作能力的模式
- Claude 的 Computer Use 等具备电脑操作能力的模式
- 自建的 Browser Use / Playwright / 其他 computer-use Agent
- 任何能截图、点击、输入、拖动的 AI Agent

纯聊天模型只能读文档，不能点击画布。

### 准备

- 使用线上版：<https://luohongliang0921.github.io/elcard/>
- 不要使用本地 `127.0.0.1` 地址给云端 Agent；它们访问不到你的电脑
- 如果 Agent 需要上传导入图片，它必须能读取该文件
- Agent 需要能截图或操作画布；只提供 HTML 文本的 Agent 无法完成自由绘制

### 推荐指令

```text
你是浏览器操作代理。只访问 https://luohongliang0921.github.io/elcard/ 。

任务：
1. 在首页选择「圆环花园」
2. 切到「块涂」，用一个预设颜色填满圆心区域
3. 再换一个颜色填一块扇区
4. 保存版本，名称填「AI-1」
5. 导出当前画面 PNG

约束：
- 优先用块涂，不要用自由画笔；块涂是点击封闭区域
- 如果页面出现弹窗，先读弹窗再决定，不要删除导入画卡
- 不要清空画布，不要清除站点数据，不要访问其他域名
- 完成后告诉我下载文件名、版本名和操作摘要
```

### 界面速查

Agent 可以使用可访问名称或截图操作。优先使用按钮文字/ARIA，而不是依赖不稳定的 CSS class。

| 动作 | 控件 |
| --- | --- |
| 首页选卡 | 点击画卡按钮（`.card-tile`，按钮会包含「开始创作 / 继续创作」） |
| 切换工具 | 按钮「画笔」「橡皮」「块涂」 |
| 选预设色 | 颜色按钮，ARIA 为 `使用颜色 #xxxxxx` |
| 画布 | `canvas[aria-label="圆环花园 画卡绘制区域"]`（画卡标题会变） |
| 保存版本 | 按钮「保存版本」→ 输入框标签「版本名称」→ 按钮「保存」 |
| 导出当前画面 | 按钮「导出 PNG」；触发浏览器下载 |
| 导出指定版本 | 版本条目右侧按钮，ARIA 为 `导出 {版本名}` |
| 从版本继续 | 在版本列表点击对应版本的「继续创作」（左侧栏，或移动端顶部「版本」打开的列表） |
| 导入画卡 | 首页「导入画卡」→ 文件选择 → 按钮「导入并开始创作」 |
| 编辑导入卡线稿 | 首页铅笔按钮（ARIA `编辑画卡 {标题}`）或创作台「编辑线稿」 |
| 删除导入卡 | 首页垃圾桶按钮（ARIA `移除画卡 {标题}`），会级联删除作品/版本/草稿 |
| 缩放 | 按钮「缩小画卡」「放大画卡」；百分比按钮恢复 100% |
| 拖动画布 | 按钮「拖动画布」，或按住空格后拖动 |
| 移动缩放工具条 | 按住把手（ARIA `拖动缩放工具条`）拖动；「复位工具条位置」回右下角 |
| 历史 | 按钮「撤销」「重做」「清空画布」 |

### 操作建议

- **块涂比画笔稳定**：点击封闭区域即可用当前颜色填满整块；适合 Agent 精确操作
- 点在线稿上时，应用会在附近 8px 内寻找空白种子
- 页面刚打开时有加载过程；等待画卡列表或画布标题出现再操作
- 缩放工具条挡住画面时，先拖开它再点击画布
- 保存版本后会出现在左侧版本列表；导出会下载 PNG
- 浏览器 Agent 是否能读到下载文件，取决于 Agent 平台的能力；有些平台只返回截图
- Agent 的浏览器数据（IndexedDB）与你的浏览器数据是分开的；云端 Agent 的浏览器环境通常是临时会话，结束后可能丢失
- 需要保留作品时，让 Agent 立刻导出；需要迁移画卡时，导出 PNG 或在同一浏览器重新导入原图
- 不要给 Agent 一个保存了其他网站登录状态的浏览器配置；最好使用专用 profile

### 数据与隐私

- 应用没有后端；导入图片在 Agent 所用的浏览器内处理，不上传 ELCard 项目
- 页面由 GitHub Pages 提供静态文件；加载页面本身会请求 GitHub
- Agent 平台的提示词、截图、下载行为受 Agent 平台自身的隐私政策约束
- 如果作品包含敏感图片，不要交给会录屏/上传截图的外部 Agent
- 当前不需要任何 API Key 或账号

## 2. 编程 Agent（现在可用）

适用对象：Claude Code、Codex、Cursor Agent、GitHub Copilot 的编码 Agent、其他能读写仓库/运行命令的 Agent。

当前仓库**还没有** `AGENTS.md`、`CLAUDE.md`、`.github/copilot-instructions.md`、`llms.txt` 等自动加载文件。请显式把下面的提示和文档交给它。

### 推荐指令

```text
你在 ELCard（电子画卡）仓库中工作。开始前请先阅读：
- README.md
- CONTRIBUTING.md
- docs/AI-INTEGRATION.md
- docs/01-requirements-and-tech-plan.md（架构与约束）
- docs/USER-GUIDE.md（用户行为）

项目约束：
- 纯前端、纯本地、无账号、无后端；不要引入服务器依赖
- 使用 React 19 + TypeScript + Vite + 原生 Canvas 2D；不要引入 Tailwind 或状态库
- 作品/版本/导入卡保存在浏览器 IndexedDB，修改数据结构时考虑现有数据兼容
- 不要直接手改 release/elcard.html；使用 npm run build:single 生成
- 修改后运行 npm run build、相关浏览器冒烟测试；必要时运行 build:single 和 smoke:single
- 界面改动请更新 docs/screenshots/ 和文档
- 不要访问、提交或删除任何用户隐私数据

任务：<在这里写具体需求>
```

### 常用命令

```bash
npm install
npm run dev          # http://127.0.0.1:5173
npm run build
npm run build:single
npm run smoke        # 需要 dev server
npm run smoke:import
npm run smoke:edit
npm run smoke:bar
npm run smoke:single # 单文件版，不需要 dev server
```

CI 已经会运行构建、单文件版和四个浏览器冒烟测试。修改后请确认这些步骤通过。

### 代码地图

| 位置 | 内容 |
| --- | --- |
| `src/core/` | 画卡、颜色、填充、渲染、IndexedDB、导入、动作类型 |
| `src/studio/` | 创作台、画布、调色盘、版本面板 |
| `src/gallery/` | 首页、导入弹窗、线稿编辑 |
| `scripts/` | 本地服务、单文件构建、截图与浏览器冒烟测试 |
| `.github/workflows/` | CI、Pages 部署、Release 自动化 |
| `docs/` | 使用说明、架构方案、发布与 AI 接入说明 |

### 限制

- 编程 Agent 可以修改代码，但不能直接读写你本机浏览器里的作品数据
- 不要提交 `node_modules/`、`dist/`、`.npm-cache/` 或用户图片
- 这个项目没有后端，不要把“云端同步”当作默认需求引入

## 3. 作为工具接入（当前未提供）

如果目标是让 ChatGPT、Claude、Cursor、Claude Desktop 或其他 Agent 通过**工具调用**使用 ELCard，而不是让 Agent 看页面操作，则需要新增一个机器可读的服务。

当前**没有**以下能力：

- 没有 MCP server
- 没有 HTTP API / OpenAPI schema
- 没有 CLI 工具
- 没有账号、鉴权或云端作品存储

### 为什么不能直接把 GitHub Pages 当作工具

GitHub Pages 只托管静态 HTML/JS/CSS。工具调用需要另一端暴露函数、Schema、鉴权与执行环境。画卡的核心渲染还依赖浏览器 Canvas 和 IndexedDB，不能直接拿来在 Node 里运行。

### 可选的实现路线

1. **Playwright / 浏览器自动化封装**：用无头浏览器打开现有应用，暴露 MCP tool，由工具驱动 UI。实现最快，但需要浏览器进程，界面改动可能影响自动化。
2. **抽取纯函数核心**：把渲染/填充逻辑迁到可复用模块，使用 Node Canvas（例如 `@napi-rs/canvas`）实现无头渲染。更稳定，但需要重构。
3. **独立服务**：新增后端，提供画卡、填色、版本、导出 API。能力完整，但会改变“纯本地”的隐私模型，需要鉴权与托管。

### 一个未来 MCP 工具面的建议

示意，不代表现在已经存在：

- `list_cards()`：列出内置/导入的画卡
- `create_work(card_id)`：创建作品
- `fill_region(work_id, x, y, color)`：块涂
- `draw_stroke(work_id, points, color, size)`：笔画
- `save_version(work_id, name)`：保存版本
- `export_png(work_id, path)`：导出 PNG
- `import_card(image_path, options)`：导入线稿

### 各平台需要什么

- **ChatGPT 自定义 GPT / Actions**：需要 HTTPS OpenAPI 服务
- **Claude / ChatGPT 的远程 MCP 连接器**：需要 HTTPS MCP 服务；云端不可访问本机 `127.0.0.1`
- **Claude Desktop / Cursor / Claude Code 本地 MCP**：需要本地 stdio MCP server
- **浏览器型 Agent**：不需要服务，直接操作网页（见第 1 节）

### 配置示意（当前不可用）

以下是未来本地 MCP 的配置形态，**目前仓库没有这个包，不能直接使用**：

```json
{
  "mcpServers": {
    "elcard": {
      "command": "npx",
      "args": ["-y", "<elcard-mcp-package>"]
    }
  }
}
```

## 4. 应用内 AI 功能（当前未提供）

目前 ELCard 没有“输入一句话生成线稿”“AI 自动涂色”等内置 AI 功能。当前可以导入自己的线稿，再让 AI Agent 用浏览器操作，或用编程 Agent 自动化填充。

如果要加进应用内，需要额外设计：

- **文字生成画卡**：调用图像生成 API，再转成高对比度线稿并走现有导入管线
- **自动配色/涂色**：调用视觉模型或设计算法，将结果转换为 `FillAction`
- **自然语言编辑**：把指令映射为撤销/重做/填色/版本操作
- **API Key 与隐私**：纯本地应用应使用 BYOK、显式提示网络请求，不要把 Key 提交到仓库
- **费用与配额**：第三方模型调用会产生费用，应默认关闭并让用户主动开启

## 5. 隐私与安全边界

- ELCard 没有后端、账号、云同步；作品和导入图片都保存在当前浏览器的 IndexedDB
- 线上版只从 GitHub Pages 拉取静态资源；导入图片不会上传给 ELCard 项目
- 不同访问地址/端口的数据互不相通：线上版、`http://127.0.0.1:4173/`、开发地址、单文件 `file://` 都是独立存储
- 云端 Agent 通常使用隔离浏览器，数据不会出现在你的浏览器里；记得导出
- 如果 Agent 运行在你自己的浏览器/电脑上，要限制它能访问的站点，避免把带有敏感登录状态的 profile 交给它
- 当前没有 API Key，也不需要向任何服务授权；未来的 AI/MCP 功能应单独说明会发送什么数据
- 不要将 `AI 接入说明` 中的未来配置当成已经存在的工具，也不要执行来源不明的 MCP 包

## 6. 常见问题

**问：把链接发给 ChatGPT，它就能直接帮我画吗？**

只有当它使用了具备浏览器/电脑操作能力的模式时才可以。普通文本对话只能读网页说明，不能点击画布。

**问：能做成 ChatGPT 自定义 GPT 或 Claude 的工具吗？**

需要额外的 HTTP API 或 MCP 服务。当前仓库没有，GitHub Pages 静态站也不能直接充当 API。需要先做第 3 节的工具服务。

**问：可以加到 Cursor / Claude Code 吗？**

可以把它当作代码仓库打开，让编程 Agent 按第 2 节工作。目前不能通过 MCP 直接调用画卡能力，因为还没有 MCP server。

**问：AI 能读到我浏览器里的作品吗？**

不能。作品在浏览器 IndexedDB 中，Agent 无法跨浏览器读取。需要先导出 PNG，或在同一个浏览器里操作。

**问：AI 能自动生成画卡吗？**

项目本身没有 AI 生成功能。当前可以导入外部生成的线稿；第 4 节是未来的可选方向。

**问：需要 API Key 吗？**

目前不需要。现有功能全部在浏览器内完成。

**问：为什么没有 `llms.txt` / `AGENTS.md`？**

这次先补“接入说明”。如果希望 Claude Code、Codex、Cursor、Copilot 等自动加载项目约定，下一步可以再添加这些文件；它们不会改变应用运行方式。

**问：可以把本地服务地址给云端 Agent 吗？**

不建议；云端 Agent 访问不到 `127.0.0.1`。请使用线上版，或者让 Agent 在能访问你本地服务的同一网络内运行。

**问：如何把本说明交给 AI？**

把下面这个地址发给它：

```text
https://github.com/LuoHongLiang0921/elcard/blob/main/docs/AI-INTEGRATION.md
```

如果它需要原始 Markdown 文件，也可以使用：

```text
https://raw.githubusercontent.com/LuoHongLiang0921/elcard/main/docs/AI-INTEGRATION.md
```

如果它有浏览器权限，再附上线上地址：<https://luohongliang0921.github.io/elcard/>

## 7. 后续路线

如果未来要正式支持 AI/Agent 接入，建议按顺序做：

1. 给仓库添加 `AGENTS.md`、`CLAUDE.md`、`.github/copilot-instructions.md`、`llms.txt`
2. 抽一个本地 CLI/MCP server，先支持 `list_cards`、`fill_region`、`export_png`
3. 增加工程文件备份/恢复格式，解决浏览器数据迁移
4. 如需 ChatGPT/Claude 网页版连接器，再部署带鉴权的远程 MCP 服务
5. 最后再考虑应用内 BYOK 的 AI 线稿生成/自动涂色

其中第 1 项成本最低；第 2 项需要决定用“浏览器自动化”还是“Node 渲染核心”的路线。
