#!/bin/sh
# Publishes the browser build (site/) as the root of the gh-pages branch of this
# repository's origin. The branch holds one commit: the current site.
#   npm run publish:site
set -e
url=$(git remote get-url origin)
rev=$(git rev-parse --short HEAD)
cd site
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="${GIT_AUTHOR_NAME:-$(git -C .. config user.name)}" -c user.email="${GIT_AUTHOR_EMAIL:-$(git -C .. config user.email)}" commit -q -m "Site built from $rev"
git push -q -f "$url" gh-pages
rm -rf .git
echo "published site/ to gh-pages ($rev)"
