#!/bin/bash
# Double-click to play on this Mac: no internet, no password. Close the window to stop the game.
cd "$(dirname "$0")" || exit 1
# a double-click does not always bring the PATH of the usual terminal along
command -v node >/dev/null || for d in /opt/homebrew/bin /usr/local/bin "$HOME"/.nvm/versions/node/*/bin; do [ -x "$d/node" ] && PATH="$d:$PATH"; done
stop() { echo; echo "$1"; [ -t 0 ] && read -r -p "Press Return to close." _; exit 1; }
command -v node >/dev/null || stop "Node.js is missing. Get it from https://nodejs.org and start me again."
node -e 'const [a, b] = process.versions.node.split("."); process.exit(+a > 22 || (+a === 22 && +b >= 18) ? 0 : 1)' || stop "Node.js is too old: version 22.18 or newer, please."
# npm writes this file last: if it is missing, a fetch was broken off
if [ ! -f node_modules/.package-lock.json ]; then
  echo "First start: fetching the building blocks. Only this once needs the internet."
  rm -rf node_modules
  npm install || stop "That did not work. Is the internet on?"
fi

# built again whenever something has changed since; next to the old one, so that a failed build does not take the game away
if [ ! -f dist/index.html ] || [ -n "$(find src public index.html tools/build.mjs package-lock.json ! -name .DS_Store -newer dist/index.html -print -quit)" ]; then
  echo "Building the game ..."
  NEW=$(mktemp -d "${TMPDIR:-/tmp}/bend-or-break.XXXXXX")
  if node tools/build.mjs --out "$NEW" >/dev/null && [ -f "$NEW/index.html" ]; then rm -rf dist && mv "$NEW" dist && chmod 755 dist
  else
    rm -rf "$NEW"; [ -f dist/index.html ] || stop "The game could not be built. The reason is above."
    echo "The newest version could not be built (the reason is above). You are playing the one before."
  fi
fi
exec node tools/serve.mjs --open
