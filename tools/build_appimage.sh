#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-dist}
mkdir -p "$out"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
tools/build_portable.sh "$stage"
tar -C "$stage" -xzf "$stage"/*.tar.gz
app="$stage/piano-sight-reading"
cp packaging/*.desktop packaging/*.svg "$app/"
cp "$app/run.sh" "$app/AppRun"
ln -s AppRun "$app/piano-sight-reading"
ARCH=$(uname -m) "${APPIMAGETOOL:-appimagetool}" "$app" "$out/piano-sight-reading-0.1.2-$(uname -m).AppImage"
