#!/bin/sh
# Puts the built application on the gh-pages branch, which GitHub Pages serves at a public address.
# Usage: npm run site [-- "commit message"]
set -eu
cd "$(dirname "$0")/.."
npm run build
touch dist/.nojekyll

branch=refs/heads/gh-pages
message=${1:-"Lectio beta drive, built from $(git rev-parse --short HEAD)"}
repository=$(git rev-parse --absolute-git-dir)
index=$(mktemp -u)
tree=$(cd dist && GIT_INDEX_FILE=$index git --git-dir="$repository" --work-tree=. add --all --force . &&
  GIT_INDEX_FILE=$index git --git-dir="$repository" write-tree)
rm -f "$index"

parent=$(git ls-remote origin "$branch" | cut -f1)
if [ -n "$parent" ]; then
  git fetch --quiet origin "$branch"
  set -- -p "$parent"
else
  set --
fi
git push origin "$(git commit-tree "$tree" "$@" -m "$message"):$branch"
