#!/usr/bin/env bash
# Buduje aplikację i publikuje dist/ na gałęzi gh-pages (GitHub Pages).
# Użycie: scripts/deploy_pages.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 build.py
python3 -I scripts/gen_mock.py >/dev/null
node tests/merge.test.mjs
tmp=$(mktemp -d)
cp -r dist/. "$tmp/"
rm -f "$tmp/caltrack-artifact.html"
touch "$tmp/.nojekyll"
src=$(git rev-parse --short HEAD)
cd "$tmp"
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C "$OLDPWD" config user.name)" -c user.email="$(git -C "$OLDPWD" config user.email)" \
  commit -q -m "Deploy CalTrack from ${src}"
git push -q -f "$(git -C "$OLDPWD" remote get-url origin)" gh-pages
cd - >/dev/null
rm -rf "$tmp"
echo "Opublikowano: https://jedzej.github.io/caltrack/"
