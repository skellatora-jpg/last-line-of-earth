#!/bin/bash
# Publish: source on `main`, playable build on `gh-pages` (GitHub Pages), Windows exe as a release asset.
# usage: bash tools/publish_github.sh [repo-name]   (needs `gh auth login` done once)
set -e
GH="${GH:-gh}"
REPO="${1:-last-line-of-earth}"
OWNER=$("$GH" api user -q .login)
ID=$("$GH" api user -q .id)
git config user.name "$OWNER"
git config user.email "$ID+$OWNER@users.noreply.github.com"
git add -A
git commit -q -m "Update game build" || true
if ! "$GH" repo view "$OWNER/$REPO" >/dev/null 2>&1; then
  "$GH" repo create "$OWNER/$REPO" --public --description "Unofficial non-commercial fan game: a pixel-art boomer-shooter FPS (browser + Windows)." --source . --remote origin
fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$OWNER/$REPO.git"
git push -u origin main
# gh-pages = contents of game/
git branch -D gh-pages >/dev/null 2>&1 || true
git subtree split --prefix game -b gh-pages
git push -f origin gh-pages
git branch -D gh-pages
"$GH" api "repos/$OWNER/$REPO/pages" -X POST -f "source[branch]=gh-pages" -f "source[path]=/" >/dev/null 2>&1 || \
  "$GH" api "repos/$OWNER/$REPO/pages" -X PUT -f "source[branch]=gh-pages" -f "source[path]=/" >/dev/null 2>&1 || true
if [ -f dist/LastLineOfEarth.exe ]; then
  TAG="build-$(date +%Y%m%d-%H%M)"
  "$GH" release create "$TAG" dist/LastLineOfEarth.exe --repo "$OWNER/$REPO" --title "Windows build $TAG" --notes "Portable Windows build. Download and run LastLineOfEarth.exe (no install)."
fi
echo "PLAY: https://$OWNER.github.io/$REPO/"
echo "REPO: https://github.com/$OWNER/$REPO"
