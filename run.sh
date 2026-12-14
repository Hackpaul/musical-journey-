#!/bin/sh
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo 'Install Python 3 first (Fedora: sudo dnf install python3 chromium).' >&2
  exit 1
fi
exec python3 "$HERE/launcher.py" "$@"
