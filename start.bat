@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo 未检测到 Node.js。
  echo 请先安装 Node.js 22 LTS：https://nodejs.org/
  pause
  exit /b 1
)

node scripts\check-node.mjs
if errorlevel 1 (
  pause
  exit /b 1
)

echo 正在准备依赖（首次需要联网下载，请稍候）...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo 依赖安装失败，请检查网络后重试。
  pause
  exit /b 1
)

echo 正在构建...
call npm run build:single
if errorlevel 1 (
  echo 构建失败，请把上方错误信息反馈给项目作者。
  pause
  exit /b 1
)

echo 正在启动本地服务...
node scripts\serve.mjs
pause
