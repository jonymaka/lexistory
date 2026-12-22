#!/bin/bash
set -e

# 切换到脚本所在项目目录
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# 补充常见 Node.js 路径（防止双击启动时 PATH 不完整）
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls "$HOME/.nvm/versions/node" 2>/dev/null | tail -n 1)/bin:$PATH"

URL="http://localhost:5173"

echo "=========================================="
echo "  词境成文 · LexiStory 一键启动"
echo "=========================================="
echo ""

# 检查 Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "❌ 未检测到 Node.js，请先安装 Node.js (https://nodejs.org/)"
  read -r -p "按回车键退出..."
  exit 1
fi

# 检查依赖
if [ ! -d "node_modules" ]; then
  echo "📦 首次运行，正在安装依赖 (npm install)..."
  npm install
  echo ""
fi

# 若服务已在运行，直接打开浏览器
if lsof -i :5173 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "✅ 服务已在运行：$URL"
  open "$URL"
  sleep 1
  exit 0
fi

# 后台等待端口就绪后自动打开浏览器
(
  for _ in $(seq 1 30); do
    if lsof -i :5173 -sTCP:LISTEN >/dev/null 2>&1; then
      open "$URL"
      exit 0
    fi
    sleep 0.5
  done
) &

echo "🚀 正在启动服务：$URL"
echo "   （保持此窗口开启，按 Ctrl + C 或关闭窗口即可停止服务）"
echo ""

npm run dev
