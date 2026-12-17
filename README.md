# Piano Sight Reading

A standalone, offline-first Windows and Linux practice application. **Version 0.1.2: functional source and course build, not a fully verified production release.** Read `docs/VERIFICATION.md` for gaps and actual test scope.

## Install

### Windows

Extract the Windows x64 portable ZIP completely and double-click **run.cmd**. It includes Python 3.13.12 and uses installed Microsoft Edge, Google Chrome or Chromium. Keep the console open during practice. Close the app window when finished. If the browser stays in the background, press Ctrl+C in the console to stop the server.

For a source checkout, install Python 3.10 or later and run `run.cmd`. To use an existing browser profile, run `run.cmd --serve` from Command Prompt and open the printed local address. The default port is 17643. The automatic launcher stores progress in a dedicated browser profile under `%LOCALAPPDATA%\Piano Sight Reading`. Use **Course → Export progress** before switching browsers, ports or computers, then **Import progress** in the new session.

Allow MIDI access in the browser and choose your instrument from the toolbar. Windows uses Web MIDI. If no instrument appears, check the browser permission and reconnect the keyboard. You can also click the on-screen keys.

To rebuild the ZIP, download the [Python x64 embeddable package](https://www.python.org/ftp/python/3.13.12/python-3.13.12-embed-amd64.zip) and run `py -3 tools/build_windows.py path\to\python-3.13.12-embed-amd64.zip`. The builder verifies the archive hash and writes the portable ZIP to `dist`. The bundled runtime includes its license in `runtime/LICENSE.txt`.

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

The AppImage build script requires the official `appimagetool` executable from https://github.com/AppImage/appimagetool/releases. Run `APPIMAGETOOL=/absolute/path/to/appimagetool ./tools/build_appimage.sh dist`. This is an app-only AppImage: host Python 3 and Chromium are still required. Run the tests and package builds manually. This checkout has no active GitHub Actions workflow.

### Debian / Ubuntu

On Debian or Ubuntu, install the provided package from a terminal:

```sh
sudo apt install ./piano-sight-reading_0.1.2_all.deb
piano-sight-reading
```

The package requires Python 3 and Chromium (or an equivalent Chromium-based executable). If installation needs to fetch dependencies, do that once while online. Everything used by the course itself is local thereafter. Launch from the application menu, or with the command above. If Chromium is not available, install it using your distro's supported method. Do not run the browser or application as root.

Alternative source installation: extract the source archive, enter its directory, and run `python3 launcher.py`. To use an already-installed browser, run `python3 launcher.py --serve` and open `http://127.0.0.1:17643/`. The loopback server never contacts an external service. Keep the default port to preserve localStorage progress. Press Ctrl+C to stop the server when launched manually.

## Optional Windows and Linux sync

Use **Course → Level sync** to share only your highest passed lesson. The Firebase project is preconfigured. On each OS, enter your piano account email and password and click **Connect**. See [sync instructions](docs/SYNC.md) to use a different project. Offline practice works without an account. The browser contacts Firebase only after you choose to connect.

## Practice

Using your keyboard’s own speakers? Uncheck **Software piano sound** above the keys. This silences piano samples for MIDI, on-screen keys and demos. MIDI input, scoring, the moving cursor, count-in and metronome keep working. The browser remembers this setting separately from lesson progress.

Plug in a USB MIDI keyboard, choose the input in the toolbar, and start. The course resumes the last selected lesson. Click keys to play without hardware. Wait for notes is the default. The cyan bar stays on the last position you played, even after you release the keys. It moves only when you play a matching note at the next position. Your mode selection carries across lessons until you close or reload the app. In wait mode, click chord notes one at a time with a mouse. On touch or MIDI, hold all chord notes together. A shared pitch across staves needs only one strike. In real-time mode start after the count-in; choose tempo before starting. Theory and course dialogs return to the same score. Next advances immediately. The first-read passages mark previews and preserve first-attempt results. Restart resets the current attempt. A pitch score of 80% or more earns a completion mark. Weaker retries keep earlier passes. The first finished attempt is recorded even if it falls below the threshold.

Choose **Course → Export progress** to save a local JSON backup. **Import progress** asks before replacing progress. Older saves retain first attempts and previews. The app recalculates completion from the recorded first and latest scores. A passing attempt overwritten by an older version cannot be recovered if neither saved score passes.

## Linux MIDI troubleshooting

Select **Digital Keyboard** or your instrument's name in the MIDI menu. In automatic mode the app skips Linux MIDI Through and tries ALSA if Web MIDI is blocked, pending or has no instrument. Choose **Use Linux ALSA** to switch manually, or **Auto-detect** to return. Click Start practice to unlock sound. Play middle C and look for **MIDI · C4** above the piano. Keyboard audio output and MIDI input are separate.

Check that your device appears with `ls /dev/snd/midiC*D*` and that your logged-in user has read permission. Check distro MIDI permissions or ALSA session configuration if needed; do not run as root. Physical MIDI hardware is not tested in the development environment. A pointer click unlocks the browser audio context. Local piano samples are included; no download required.

## Build / tests

No npm install or runtime Python package dependencies. From the project root:

```sh
node --test tests/engine.test.mjs
python3 -m unittest discover -s tests -v
tools/build_portable.sh dist
tools/build_deb.sh dist  # requires dpkg-deb
```

Regenerate assets on Debian with these build-only dependencies (network needed to install them): `texlive-music`, `texlive-latex-base`, `texlive-latex-recommended`, `libfluidsynth3`, `timgm6mb-soundfont`, Python with PyMuPDF installed. Use `python tools/build_course.py` and `python tools/build_audio.py`. The audio builder uses the original TimGM6mb bank under `assets/`. No fonts are redistributed; rendered score SVGs contain paths.

Architecture: Python stdlib loopback HTTP launcher + Chromium app window, JavaScript modules, MusiXTeX engraved SVG and MusicXML from a common event model, local sampled audio using Web Audio, browser localStorage. The static engraving is deliberate for offline delivery and consistent appearance. No imported third-party JavaScript or npm lockfile is necessary.

## Curriculum and licenses

400 exercise records and MusicXML scores, across 15 stages. Includes original pattern-based melodic, rhythm, grand-staff, hymn, gospel, worship, Tamil Christian-inspired and jazz studies; two public-domain tune excerpts in progressively different arrangements. See `docs/SOURCES.md`, `docs/repertoire.json`, and `docs/VERIFICATION.md`. Code GPL-2.0-only; original educational content CC0-1.0; sample bank GPL-2 with attribution.
