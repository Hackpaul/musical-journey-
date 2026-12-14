#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=${1:-dist}
mkdir -p "$out"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir "$stage/SOURCES"
tools/build_portable.sh "$stage/SOURCES"
cp packaging/*.desktop packaging/*.svg "$stage/SOURCES/"
rpmbuild -bb --define "_tmppath $stage" --define "_topdir $stage" packaging/piano-sight-reading.spec
cp "$stage"/RPMS/noarch/*.rpm "$out/"
