#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
ROOT=$(pwd)
OUT=${1:-"$ROOT/dist"}
mkdir -p "$OUT"; OUT=$(realpath "$OUT")
STAGE=$(mktemp -d); trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/DEBIAN" "$STAGE/usr/lib/piano-sight-reading" "$STAGE/usr/bin" "$STAGE/usr/share/applications" "$STAGE/usr/share/doc/piano-sight-reading"
cat > "$STAGE/DEBIAN/control" <<'EOF'
Package: piano-sight-reading
Version: 0.1.2
Section: education
Priority: optional
Architecture: all
Depends: python3, chromium | chromium-browser | google-chrome-stable
Maintainer: Piano Sight Reading Project
Description: Offline piano sight-reading practice application
 MusicXML course, engraved scores, local piano audio and MIDI practice modes.
EOF
cp -a web launcher.py scores assets "$STAGE/usr/lib/piano-sight-reading/"
cp LICENSE docs/SOURCES.md docs/VERIFICATION.md "$STAGE/usr/share/doc/piano-sight-reading/"
cp assets/SoundFont-COPYRIGHT "$STAGE/usr/share/doc/piano-sight-reading/copyright"
cat > "$STAGE/usr/bin/piano-sight-reading" <<'EOF'
#!/bin/sh
exec python3 /usr/lib/piano-sight-reading/launcher.py "$@"
EOF
chmod 755 "$STAGE/usr/bin/piano-sight-reading"
cat > "$STAGE/usr/share/applications/piano-sight-reading.desktop" <<'EOF'
[Desktop Entry]
Name=Piano Sight Reading
Comment=Offline MIDI piano practice
Exec=piano-sight-reading
Icon=multimedia-player
Terminal=false
Type=Application
Categories=Education;Music;
EOF
find "$STAGE" -type d -exec chmod 755 {} +
find "$STAGE" -type f ! -path '*/usr/bin/*' -exec chmod 644 {} +
dpkg-deb --root-owner-group --build "$STAGE" "$OUT/piano-sight-reading_0.1.2_all.deb"
