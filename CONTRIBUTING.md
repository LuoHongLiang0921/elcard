# 贡献指南

感谢你愿意帮助 ELCard 变得更好！这是一个纯前端、纯本地的副业项目，欢迎各种规模的贡献：修 bug、加功能、改进文档、补充画卡、翻译、反馈使用体验。

## 行为准则

参与本项目即表示你同意遵守 [行为准则](CODE_OF_CONDUCT.md)。请保持友善、尊重不同观点。

## 可以贡献什么

- 报告 bug 或复现步骤
- 提出功能建议，最好说明使用场景
- 改进代码、测试、文档或截图
- 提供白底黑线的画卡素材（需确认你有权分发）
- 改进中文/英文文案或翻译

## 本地开发

环境要求：Node.js 20.19+ 或 22.12+（推荐 22 LTS）、安装 Chrome（浏览器冒烟测试需要）。

```bash
npm install
npm run dev        # 开发模式 http://127.0.0.1:5173
npm run build      # 类型检查 + 生产构建
npm run build:single  # 生成 release/elcard.html
npm start          # 构建 + 本地服务 http://127.0.0.1:4173
```

浏览器冒烟脚本需要先启动开发服务器：

```bash
npm run smoke
npm run smoke:import
npm run smoke:edit
npm run smoke:bar
```

单文件版冒烟不需要开发服务器：

```bash
npm run build:single
npm run smoke:single
```

## 代码约定

- 使用 TypeScript 与手写 CSS + CSS 变量，不引入 Tailwind、Zustand 等额外状态/样式框架
- 画布逻辑使用原生 Canvas 2D；绘制层与线稿层分离
- 交互同时考虑鼠标、触控和手写笔；工具栏要可键盘操作
- 修改涂色/块涂/导入/导出时，尽量同时补充对应的冒烟测试
- 变更界面后请重新生成截图：`npm run screenshots`
- 不要手动编辑 `release/elcard.html`；它由 `npm run build:single` 生成
- 不要提交 `node_modules/`、`dist/` 或 `.npm-cache/`

## 提交 PR

1. 先开 Issue 描述问题或方案，较大改动先对齐思路
2. 从 `main` 切出分支，保持每个 PR 聚焦一个主题
3. 运行 `npm run build` 和相关冒烟测试
4. 在 PR 描述里写清楚：改了什么、为什么、如何验证、是否更新了截图/文档
5. 界面改动请附前后截图或 GIF

## 提交信息

推荐使用 Conventional Commits 风格，但不是硬性要求：

```
feat: 支持导入 SVG 线稿
fix: 修复工具栏在窄屏下的位置
docs: 补充备份与恢复说明
```

## 发布

维护者会按需创建版本标签（如 `v0.1.0`）。推送 `v*` 标签会触发 Release 工作流，自动构建并上传 `release/elcard.html`。

## 许可

提交贡献即表示你同意代码以 [MIT](LICENSE) 许可发布。第三方依赖许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本项目不要求签署 CLA。
