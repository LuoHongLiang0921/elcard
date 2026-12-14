# 电子画卡 · ELCard

一款纯前端、无需账号的电子涂色应用：选择内置画卡或导入自己的白底线稿，自由调色、画笔涂抹、整块填色、缩放查看，保存版本并回到任意旧版本继续创作，最后导出 PNG。

A local-first, browser-based coloring app. Pick a built-in card or import your own line art, color with a brush or bucket fill, zoom and pan, keep versioned snapshots, and export PNG. No account, no server.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node](https://img.shields.io/badge/Node-20.19%2B%20%7C%2022.12%2B-3c873a)
![React](https://img.shields.io/badge/React-19-61dafb)
[![CI](https://github.com/LuoHongLiang0921/elcard/actions/workflows/ci.yml/badge.svg)](https://github.com/LuoHongLiang0921/elcard/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/LuoHongLiang0921/elcard/actions/workflows/deploy.yml/badge.svg)](https://github.com/LuoHongLiang0921/elcard/actions/workflows/deploy.yml)
[![Latest release](https://img.shields.io/github/v/release/LuoHongLiang0921/elcard?display_name=tag)](https://github.com/LuoHongLiang0921/elcard/releases)

仓库：<https://github.com/LuoHongLiang0921/elcard>

[在线体验](https://luohongliang0921.github.io/elcard/) · [最新 Release](https://github.com/LuoHongLiang0921/elcard/releases) · [下载最新单文件版](https://github.com/LuoHongLiang0921/elcard/releases/latest/download/elcard.html)

![创作台](docs/screenshots/studio.png)

## 立即使用

### 方式一：在线版（GitHub Pages）

仓库通过 GitHub Actions 自动部署到 GitHub Pages，推送 `main` 后更新。

访问地址：

```
https://luohongliang0921.github.io/elcard/
```

同一个站点也可以直接下载免安装单文件版：`/elcard.html`。

> 数据保存在当前浏览器中，在线版与本地版/不同端口之间的数据互不相通。

### 方式二：本地一键启动

下载仓库（GitHub 页面 **Code → Download ZIP**）并解压，然后安装 **Node.js 22 LTS**（最低 20.19+ 或 22.12+）：<https://nodejs.org/>

| 系统 | 操作 |
| --- | --- |
| macOS | 双击 `start.command`；若系统拦截，右键 → 打开，或终端运行 `./start.sh` |
| Windows | 双击 `start.bat` |
| Linux / 终端 | `./start.sh` |

脚本会自动完成：安装依赖 → 构建 → 启动本地服务 → 打开浏览器（`http://127.0.0.1:4173/`）。首次运行需要联网下载依赖，之后可离线使用。本地服务同时提供单文件版：`http://127.0.0.1:4173/elcard.html`。

### 方式三：免安装单文件版

从 [最新 Release](https://github.com/LuoHongLiang0921/elcard/releases/latest/download/elcard.html) 下载 `elcard.html`（仓库内也有 [`release/elcard.html`](release/elcard.html)），用 Chrome 或 Edge 打开即可，不需要 Node.js、不需要联网。

- 已在 Chrome 下验证：打开、绘制、保存版本、刷新恢复均正常
- 部分浏览器会限制 `file://` 页面的本地存储；如遇存储提示，请改用方式一或方式二
- 下载后用 `file://` 打开的单文件版，与本地服务的浏览器数据互相独立

### 开发者手动运行

```bash
npm install
npm run dev          # 开发模式，默认 http://127.0.0.1:5173
npm run build        # 类型检查 + 生产构建
npm start            # 构建 + 启动本地服务，默认 http://127.0.0.1:4173
npm run preview      # 预览生产构建
npm run build:single # 重新生成 release/elcard.html
```

## 功能

- **画卡**：内置「圆环花园」「方正之间」2 张线稿，玩家自主选择
- **画卡导入**：支持 PNG / JPG / WebP，自动去白底，可选裁白边、完整显示/裁切填满、纸张颜色
- **线稿编辑**：导入卡可裁切或擦掉多余线条（例如外圈黑边），支持撤销与还原
- **调色盘**：27 个预设色、A/B 双色混合、8 格自定义颜色、原生取色器
- **画笔 / 橡皮**：2–64px、指针平滑、手写笔压感、像素擦除
- **块涂**：点击线稿封闭区域整块填色，支持撤销、版本与导出
- **缩放 / 平移**：50%–300%，按钮、滚轮、双指捏合；工具条可拖动、记忆位置、一键复位
- **涂改**：撤销 / 重做 50 步、清空画布（可撤销）
- **版本**：保存快照 + 缩略图；从任意旧版本继续创作会形成新分支
- **导出**：当前画面或指定版本，1800×2400 PNG
- **本地存储**：草稿自动保存、刷新恢复；IndexedDB 保存画卡/作品/版本/草稿
- **导入卡管理**：移除导入卡时级联清理它的作品、版本与草稿
- **响应式**：桌面三栏、平板、手机；支持触控与手写笔

详细操作见 [使用说明](docs/USER-GUIDE.md)。

## 截图

| 首页 | 版本与续画 |
| --- | --- |
| ![首页](docs/screenshots/gallery.png) | ![版本](docs/screenshots/versions.png) |

| 缩放 195% | 手机端块涂 |
| --- | --- |
| ![缩放](docs/screenshots/zoom.png) | ![手机](docs/screenshots/mobile.png) |

| 画卡导入 | 线稿编辑 |
| --- | --- |
| ![导入](docs/screenshots/import.png) | ![编辑](docs/screenshots/edit.png) |

| 可移动的缩放工具条 | 编辑后继续创作 |
| --- | --- |
| ![工具条](docs/screenshots/zoom-bar.png) | ![编辑结果](docs/screenshots/edit-result.png) |

## 给 AI / AI Agent

当前项目没有 MCP server、HTTP API 或账号系统：

- **浏览器型 Agent**：直接打开线上版，按页面操作；可用本文档中的 prompt 和界面速查
- **编程 Agent**（Claude Code、Codex、Cursor、Copilot）：打开仓库并阅读 README / CONTRIBUTING / 架构文档
- **工具调用 / 自定义 GPT / Claude connector**：需要未来新增 MCP 或 HTTP 服务，当前不可用

详细边界、可直接复制的 prompt、UI 操作速查和 MCP 路线见 [AI 接入说明](docs/AI-INTEGRATION.md)。

## 文档

- [使用说明（图文）](docs/USER-GUIDE.md)
- [给 AI / AI Agent 的接入说明](docs/AI-INTEGRATION.md)
- [贡献指南](CONTRIBUTING.md)
- [行为准则](CODE_OF_CONDUCT.md)
- [安全策略](SECURITY.md)
- [变更日志](CHANGELOG.md)
- [第三方许可](THIRD_PARTY_NOTICES.md)
- [需求与技术方案](docs/01-requirements-and-tech-plan.md)
- [发布到 GitHub 指南](docs/PUBLISHING.md)

## 技术实现

| 层 | 方案 |
| --- | --- |
| 框架 | React 19 + TypeScript + Vite |
| 画布 | 原生 Canvas 2D，涂色层 + 线稿层；CSS transform 缩放/平移 |
| 输入 | Pointer Events（鼠标 / 触摸 / 手写笔），`getCoalescedEvents()` + EMA 平滑，双指手势 |
| 块涂 | 线稿 alpha 生成 1800×2400 遮罩，扫描线泛洪填充 |
| 撤销 | 动作快照栈（笔画 / 块涂），最多 50 步，整层重放 |
| 画卡导入 | 亮度键控去白底，1800×2400 透明 PNG，支持裁白边/完整/填满 |
| 线稿编辑 | 裁切重排 + `destination-out` 擦线，PNG 快照撤销 |
| 存储 | IndexedDB（`idb`），`cards` / `artworks` / `versions` / `drafts` 四张表 |
| 导出 | 1800×2400 PNG，支持当前画面或指定版本 |
| 样式 | 手写 CSS + CSS 变量，无 UI 框架 |

更完整的设计说明见 [需求与技术方案](docs/01-requirements-and-tech-plan.md)。

## 数据与隐私

- 作品、版本、草稿、导入画卡、缩放工具条位置都只保存在当前浏览器，不上传服务器
- 导入图片不会离开本机
- 清除站点数据、无痕模式或换浏览器会导致数据丢失，重要作品请导出 PNG
- 不同访问地址 / 端口使用不同的浏览器存储；不要随意切换地址（在线站点的 `/elcard.html` 与主页同源，数据共享）
- 没有账号与云同步；换设备不会自动同步

## 浏览器支持

目标环境：Chrome / Edge 110+、Safari 16.4+、Firefox 110+，iOS / Android 主流浏览器。

自动化与人工验证主要在桌面 Chrome 完成；移动端验证了触控绘制、双指缩放/平移和编辑器布局。

## 验证

需要本机安装 Chrome。浏览器冒烟脚本需要先运行 `npm run dev`；单文件脚本不需要开发服务器。

```bash
npm run dev             # 浏览器冒烟测试需要
npm run smoke           # 绘制 / 版本 / 块涂 / 缩放 / 导出
npm run smoke:import    # 画卡导入 / 删除 / 级联清理
npm run smoke:edit      # 线稿裁切去黑框 / 保存 / 编辑后创作
npm run smoke:bar       # 缩放工具条拖动 / 记忆 / 复位
npm run build:single
npm run smoke:single    # 免安装单文件版
```

`npm run screenshots` 可重新生成文档截图。CI 会运行构建、单文件版和四个浏览器冒烟测试；Release 工作流会在推送 `v*` 标签时自动构建并上传单文件。

## 已知限制

- 内置只有 2 张程序化线稿，尚未接入素材库与随机出卡
- 版本暂不支持重命名、删除；版本树以「基于 vX」标签展示
- 块涂覆盖区域内已有笔刷颜色，不支持颜色容差填充或跨线稿填充
- 导入支持 PNG / JPG / WebP，不支持 SVG / PDF / HEIC
- 线稿编辑只对导入卡开放；保存后已有版本使用新线稿重绘，版本缩略图不会自动更新
- 导出固定 2x PNG、带纸张底色；透明底/多倍率未做
- iOS Safari 若拦截自动下载，可长按图片保存
- 单文件版在部分浏览器上可能无法持久化 `file://` 数据，建议 Chrome/Edge 或使用本地服务

## 贡献

欢迎提交 Issue / PR。开始前请阅读 [贡献指南](CONTRIBUTING.md) 和 [行为准则](CODE_OF_CONDUCT.md)。新增功能后请至少运行 `npm run build` 和相关冒烟脚本，并把新的界面截图更新到 `docs/screenshots/`。

## 许可

[MIT](LICENSE)

第三方依赖许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## English

ELCard is a local-first, browser-based coloring app. Choose a built-in card or import your own PNG/JPG/WebP line art, color with a brush or bucket fill, zoom and pan, save versioned snapshots, and export PNG. Everything stays in your browser (IndexedDB); no account or server.

- **Online**: open <https://luohongliang0921.github.io/elcard/>.
- **Local one-click**: install Node.js 22, then double-click `start.command` (macOS) or `start.bat` (Windows), or run `./start.sh`.
- **No install**: download [the latest single-file release](https://github.com/LuoHongLiang0921/elcard/releases/latest/download/elcard.html) and open it in Chrome/Edge.

For AI / AI-agent usage and boundaries, see [docs/AI-INTEGRATION.md](docs/AI-INTEGRATION.md) (Chinese).

See [docs/USER-GUIDE.md](docs/USER-GUIDE.md) for the full guide (Chinese).
