#!/bin/bash
# Double-click to play Bloody Feather on a Mac (also works on Linux).
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
if ! command -v node >/dev/null 2>&1; then
  echo
  echo " Bloody Feather needs Node.js, a free program. It is not installed yet."
  echo " Get the LTS version from https://nodejs.org/en/download, install it,"
  echo " then double-click start-mac again."
  command -v open >/dev/null 2>&1 && open https://nodejs.org/en/download
  read -r -p " Press Enter to close. " _
  exit 1
fi
while true; do node server.mjs --open; [ $? -eq 42 ] || break; done
read -r -p "Press Enter to close. " _
