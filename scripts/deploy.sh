#!/usr/bin/env bash
# 一键部署到 GitHub Pages（gh-pages 分支直传 dist，无需 workflow scope）
set -e

REPO="https://github.com/eddyshiyang1230-afk/star-messenger.git"
URL="https://eddyshiyang1230-afk.github.io/star-messenger/"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

cd "$ROOT"
echo "▶ 构建中…"
npm run build >/dev/null

echo "▶ 推送 gh-pages 分支…"
cd dist
touch .nojekyll
rm -rf .git
git init -q
git checkout -q -b gh-pages
git add -A
git -c user.email=dev@local -c user.name=dev commit -q -m "deploy: $(date '+%Y-%m-%d %H:%M:%S')"
git push -f -q "$REPO" gh-pages

echo "✅ 部署完成"
echo "🔗 $URL"
echo "（CDN 刷新约 30~60s 生效）"
