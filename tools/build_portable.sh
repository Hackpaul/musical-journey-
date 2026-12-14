#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-dist}
mkdir -p "$out"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
app="$stage/piano-sight-reading"
mkdir "$app"
cp -R web launcher.py scores assets run.sh docs LICENSE README.md "$app/"
chmod +x "$app/run.sh"
tar -C "$stage" -czf "$out/piano-sight-reading-0.1.2-linux-portable.tar.gz" piano-sight-reading
