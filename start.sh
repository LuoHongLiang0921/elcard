#!/usr/bin/env bash
# ELCard 本地一键启动：安装依赖 → 构建 → 启动本地服务
set -u
cd "$(dirname "$0")" || exit 1

pause() {
  if [ -t 0 ]; then
    echo
    read -r -p "按回车键退出..." _
  fi
}

if ! command -v node >/dev/null 2>&1; then
  echo "未找到 Node.js。"
  echo "请先安装 Node.js 22 LTS：https://nodejs.org/"
  pause
  exit 1
fi

if ! node scripts/check-node.mjs; then
  pause
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "未找到 npm，请重新安装 Node.js。"
  pause
  exit 1
fi

echo "正在准备依赖（首次需要联网下载，请稍候）..."
if ! npm install --no-audit --no-fund; then
  echo "依赖安装失败，请检查网络后重试。"
  pause
  exit 1
fi

echo "正在构建..."
if ! npm run build:single; then
  echo "构建失败，请把上方错误信息反馈给项目作者。"
  pause
  exit 1
fi

echo "正在启动本地服务..."
node scripts/serve.mjs
status=$?
if [ "$status" -ne 0 ]; then
  pause
fi
exit "$status"
