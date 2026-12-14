# 发布到 GitHub 指南

这份清单把 ELCard 从本地项目发布成公开仓库，并启用在线访问与免安装下载。

## 1. 发布前检查

```bash
npm install
npm run build
npm run build:single
npm run smoke:single
```

可选（需要先启动 `npm run dev` 并安装 Chrome）：

```bash
npm run smoke
npm run smoke:import
npm run smoke:edit
npm run smoke:bar
```

确认：

- [ ] `README.md` 里的截图是最新的（`npm run screenshots` 可重新生成）
- [ ] `release/elcard.html` 是最新代码构建的（`npm run build:single`）
- [ ] `LICENSE` 中的版权人可按需要修改
- [ ] 没有提交 `node_modules/`、`dist/`、`.npm-cache/`
- [ ] 没有个人路径、密钥、测试数据

## 2. 创建并推送仓库

如果还没有 Git 仓库：

```bash
git init -b main
git add .
git commit -m "Initial release: ELCard"
```

远程仓库已经创建：<https://github.com/LuoHongLiang0921/elcard>。推送：

```bash
git remote add origin https://github.com/LuoHongLiang0921/elcard.git
git push -u origin main
```

> 自动部署工作流监听 `main` 分支。如果你的默认分支叫 `master`，请修改 `.github/workflows/deploy.yml`，或在 GitHub 把默认分支改成 `main`。

## 3. 开启 GitHub Pages

1. 打开仓库 **Settings → Pages**
2. **Build and deployment → Source** 选择 **GitHub Actions**
3. 推送 `main`，或手动运行 **Actions → Deploy to GitHub Pages → Run workflow**
4. 等待工作流完成后，访问：

```
https://luohongliang0921.github.io/elcard/
```

工作流会：

- `npm ci`
- `npm run build`
- 生成单文件 `dist/elcard.html`
- 上传 `dist/` 并部署到 Pages

站点地址下的 `/elcard.html` 就是免安装单文件版，可以直接给其他人下载。

## 4. 单文件版本

仓库里提交的 [`release/elcard.html`](../release/elcard.html) 是免安装版本：

- 每次改完代码运行 `npm run build:single`
- 该命令同时更新 `release/elcard.html` 和 `dist/elcard.html`
- GitHub Pages 上的 `/elcard.html` 由工作流自动生成，始终与最新代码一致

如果不想在仓库里提交构建产物，可以把 `release/` 加入 `.gitignore`，只依赖 Pages 上的单文件；但这样别人不能直接从仓库下载。

## 5. 创建 Release

仓库内置 Release 工作流（`.github/workflows/release.yml`）。推送 `v*` 标签会自动：

- 构建并验证 `release/elcard.html`
- 创建 GitHub Release
- 把单文件作为 Release 资产上传
- 自动生成 Release Notes

```bash
git tag v0.1.0
git push origin v0.1.0
```

之后每次发版只需更新 `package.json` 版本并推送新标签，例如 `v0.2.0`。

也可以在 GitHub 的 Release 页面附上说明。若想手动执行：

```bash
gh release create v0.1.0 release/elcard.html --title "ELCard v0.1.0" --generate-notes
```

## 6. 仓库信息与设置

在仓库首页 **About** 右侧的齿轮填写：

- Description：`纯前端、纯本地的电子画卡：画笔/块涂、画卡导入与线稿编辑、版本回溯、PNG 导出。Local-first browser coloring app.`
- Topics：`coloring-book`、`drawing-app`、`canvas`、`react`、`typescript`、`vite`、`indexeddb`、`local-first`、`offline-first`
- Website：`https://luohongliang0921.github.io/elcard/`
- Social preview：`docs/screenshots/studio.png`

其他设置：

- **Settings → Features**：确认 Issues 已开启；Discussions 按需开启；Wiki、Projects 不用则关闭
- **Settings → Code security and analysis**：开启 Dependabot alerts、Dependabot security updates；公开仓库还可按需开启 Secret scanning / Push protection
- **Settings → Security**：开启 Private vulnerability reporting（`SECURITY.md` 的私下报告入口依赖它）
- **Settings → Pages**：Source 必须是 GitHub Actions
- **Settings → Rules / Branches**：CI 稳定后，可为 `main` 要求 PR 和 CI 状态检查，并禁止强推

## 7. 关于数据与地址

- 浏览器数据按「协议 + 域名 + 端口」隔离：
  - 在线版：`https://luohongliang0921.github.io/elcard/`
  - 本地服务：`http://127.0.0.1:4173/`
  - 开发服务器：`http://127.0.0.1:5173/`
  - 单文件：`file://...`
- 这些地址的数据互不相通，切换前建议导出 PNG
- 不要把本地服务端口随意改掉，否则浏览器会把它当成新站点

## 8. 首次发布后的检查

- [ ] 首页能打开，两个内置画卡显示正常
- [ ] 导入一张 PNG 能出现预览并进入创作台
- [ ] 编辑线稿能裁掉外框、保存后创作台生效
- [ ] 保存版本、继续创作、导出 PNG 正常
- [ ] 移动到缩放工具条、刷新恢复、复位正常
- [ ] 手机宽度下布局可用
- [ ] Pages 的 `/elcard.html` 能下载并打开
- [ ] CI 中的单文件版和四个浏览器冒烟测试都通过
- [ ] 标签 `v0.1.0` 已创建，Release 中能下载 `elcard.html`
- [ ] Issue 模板和 PR 模板显示正常

## 9. 更新发布

修改代码后：

```bash
npm run build
npm run build:single
git add .
git commit -m "feat: ..."
git push
```

CI 会运行构建、单文件版和浏览器冒烟测试；Pages 会随 `main` 自动重新部署。若改了界面，记得重新生成 `docs/screenshots/`。

发版：

```bash
# 修改 package.json 中的 version，并更新 CHANGELOG.md
npm run build
npm run build:single
git add .
git commit -m "chore(release): v0.2.0"
git push
git tag v0.2.0
git push origin v0.2.0
```

标签推送后 Release 工作流会自动创建 Release 并上传单文件。

## 10. 安全与维护

- 项目没有后端、没有密钥，也没有用户数据上传
- `.github/dependabot.yml` 已配置 npm 与 GitHub Actions 的每周更新
- 第三方依赖的安全公告可以通过 GitHub Dependabot 关注，并在 Settings 中开启 security updates
- 升级依赖后请至少运行 `npm run build` 和浏览器冒烟脚本
- 保留 MIT 许可证与 `THIRD_PARTY_NOTICES.md` 中的许可声明
