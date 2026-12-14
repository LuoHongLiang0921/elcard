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

## 5. 创建 Release（可选，推荐）

可以把单文件挂到 Release，给不方便克隆仓库的人直接下载：

```bash
gh release create v0.1.0 release/elcard.html \
  --title "ELCard v0.1.0" \
  --notes "首个公开版本：内置画卡、导入画卡、线稿编辑、版本、块涂、缩放、导出。"
```

## 6. 仓库信息建议

- Description：`纯前端电子画卡：涂色、块涂、画卡导入、线稿编辑、版本与导出`
- Topics：`coloring`、`drawing`、`canvas`、`react`、`typescript`、`offline`、`indexeddb`
- Website：填写 Pages 地址
- 勾选 **Settings → Features → Issues**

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

## 9. 更新发布

修改代码后：

```bash
npm run build
npm run build:single
git add .
git commit -m "feat: ..."
git push
```

Pages 会随 `main` 自动重新部署。若改了界面，记得重新生成 `docs/screenshots/`。

## 10. 安全与维护

- 项目没有后端、没有密钥，也没有用户数据上传
- 第三方依赖的安全公告可以通过 GitHub Dependabot 关注
- 升级依赖后请至少运行 `npm run build` 和浏览器冒烟脚本
- 保留 MIT 许可证中的版权与许可声明
