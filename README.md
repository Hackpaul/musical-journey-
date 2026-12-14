# Piano Sight Reading

A standalone, offline-first Linux practice application. **Version 0.1.2: functional source and course build, not a fully verified production release.** Read `docs/VERIFICATION.md` for gaps and actual test scope.

## Install

### Fedora (recommended portable distribution)

Install runtime dependencies once, while online, then extract the downloaded archive and start the app as your ordinary desktop user:

```sh
sudo dnf install python3 chromium
mkdir -p ~/.local/opt
tar -xzf piano-sight-reading-0.1.2-linux-portable.tar.gz -C ~/.local/opt
~/.local/opt/piano-sight-reading/run.sh
```

All 400 lessons and the piano samples are included. Chromium uses the normal system audio stack (typically PipeWire on Fedora Workstation); no separate audio server or root privileges are needed. USB MIDI uses Web MIDI or the raw ALSA fallback. If needed, install `alsa-utils` and inspect devices using `aconnect -l` and `ls -l /dev/snd/midiC*D*`. Do not change device permissions globally. Actual Fedora desktop, PipeWire output and MIDI hardware remain unverified.

Native RPM build (on Fedora, from the source checkout):

```sh
sudo dnf install rpm-build
./tools/build_rpm.sh dist
sudo dnf install ./dist/piano-sight-reading-0.1.2-1*.noarch.rpm
piano-sight-reading
```

The AppImage build script requires the official `appimagetool` executable from https://github.com/AppImage/appimagetool/releases. Run `APPIMAGETOOL=/absolute/path/to/appimagetool ./tools/build_appimage.sh dist`. This is an app-only AppImage: host Python 3 and Chromium are still required. Neither RPM nor AppImage was built in the restricted development environment; the portable archive was built and tested at the HTTP service level. CI is configured for these formats, but has not run remotely.

### Debian / Ubuntu

On Debian or Ubuntu, install the provided package from a terminal:

```sh
sudo apt install ./piano-sight-reading_0.1.2_all.deb
piano-sight-reading
```

The package requires Python 3 and Chromium (or an equivalent Chromium-based executable). If installation needs to fetch dependencies, do that once while online. Everything used by the course itself is local thereafter. Launch from the application menu, or with the command above. If Chromium is not available, install it using your distro's supported method. Do not run the browser or application as root.

Alternative source installation: extract the source archive, enter its directory, and run `python3 launcher.py`. To use an already-installed browser, run `python3 launcher.py --serve` and open `http://127.0.0.1:17643/`. The loopback server never contacts an external service. Keep the default port to preserve localStorage progress. Press Ctrl+C to stop the server when launched manually.

## Practice

Plug in a USB MIDI keyboard, choose the input in the toolbar, and start. The course resumes the last selected lesson. Click keys to play without hardware. In wait mode press all required chord notes together. In real-time mode start after the count-in; choose tempo before starting. Theory and course dialogs return to the same score. Next advances immediately. The first-read passages mark previews and preserve first-attempt results. Restart resets an attempt, not recorded progress.

## MIDI troubleshooting

Chromium's Web MIDI is attempted first. If unavailable/no devices are exposed, a raw Linux MIDI fallback attempts to read `/dev/snd/midiC*D*`. Check that your device appears with `ls /dev/snd/midiC*D*` and that your logged-in user has read permission. Check distro MIDI permissions or ALSA session configuration if needed; do not run as root. Physical MIDI hardware is not tested in the development environment. A pointer click unlocks the browser audio context. Local piano samples are included; no download required.

## Build / tests

No npm install or runtime Python package dependencies. From the project root:

```sh
node --test tests/engine.test.mjs
python3 -m unittest discover -s tests -v
tools/build_deb.sh dist
```

Regenerate assets on Debian with these build-only dependencies (network needed to install them): `texlive-music`, `texlive-latex-base`, `texlive-latex-recommended`, `libfluidsynth3`, `timgm6mb-soundfont`, Python with PyMuPDF installed. Use `python tools/build_course.py` and `python tools/build_audio.py`. The audio builder uses the original TimGM6mb bank under `assets/`. No fonts are redistributed; rendered score SVGs contain paths.

Architecture: Python stdlib loopback HTTP launcher + Chromium app window, JavaScript modules, MusiXTeX engraved SVG and MusicXML from a common event model, local sampled audio using Web Audio, browser localStorage. The static engraving is deliberate for offline delivery and consistent appearance. No imported third-party JavaScript or npm lockfile is necessary.

## Curriculum and licenses

400 exercise records and MusicXML scores, across 15 stages. Includes original pattern-based melodic, rhythm, grand-staff, hymn, gospel, worship, Tamil Christian-inspired and jazz studies; two public-domain tune excerpts in progressively different arrangements. See `docs/SOURCES.md`, `docs/repertoire.json`, and `docs/VERIFICATION.md`. Code GPL-2.0-only; original educational content CC0-1.0; sample bank GPL-2 with attribution.

## GitHub delivery

Requested destination: https://github.com/Hackpaul/musical-journey- (Paul Raj / Hackpaul). The application is independent of previous music-learning apps. The repository was initially empty. Local Git networking is unavailable in the build environment, and the connector rejected the initial commit (HTTP 403). Use the Git bundle to retain local history.

```sh
git clone piano-sight-reading-fedora.bundle piano-sight-reading
cd piano-sight-reading
git remote set-url origin https://github.com/Hackpaul/musical-journey-.git
git ls-remote origin
git push -u origin main
```

The included Actions workflow validates the course and is configured to build DEB, portable, RPM and app-only AppImage artifacts. See docs/VERIFICATION.md for verified functionality and limitations.
