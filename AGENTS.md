# AGENTS.md — Piano Sight Reading

## 1. Mission and baseline
Repository: `Hackpaul/musical-journey-`. Remote `main` inspected at `5fe50b0928eb46e7ca2dd976087c3364cf21b3b5` (v0.1.2 runtime). This is a standalone offline sight-reading book, not a DAW or general music-learning platform. Theory is an immediate prerequisite, not a separate course. Preserve the dark navy toolbar, pale engraved score, cyan cursor, full-width keyboard, gold expected keys and cyan pressed keys. Normal flow: learn → sight-read → feedback → Next. Only opt-in Firebase level sync (web/sync.mjs, web/sync-ui.mjs, docs/SYNC.md) may use an account and cloud storage. No ads, other uploads, guitar, ear training or unrelated dashboards.

## 2. Repository map
Remote main contains the portable runtime, not the full development tree. README, launcher, UI modules, course JSON and a sample SVG matched the local v0.1.2 source by Git blob hash. Both middle-C audio layers and final-stage score/SVG were also found remotely.

| Path | Responsibility |
| --- | --- |
| `README.md` | Installation and historical delivery notes |
| `run.sh` | POSIX portable entry point |
| `launcher.py` | Python loopback server, browser launch, Linux raw MIDI fallback |
| `web/index.html` | Toolbar, score, dialogs and piano DOM |
| `web/style.css` | Reference layout, responsive proportions, visual states |
| `web/app.mjs` | UI coordination, input, playback, sampled audio, theory, progress (loaded via web/startup.mjs) |
| `web/engine.mjs` | Independent wait/real-time scoring and MIDI decoding |
| `web/course.json` | Ordered generated lesson bank |
| `web/engraved/<id>.svg` | Static engraved notation, synchronized with cursor anchors |
| `scores/<id>.musicxml` | Interchange scores, not runtime engraving input |
| `web/audio/<pitch>-<layer>.wav` | Sample bank, pitches 21–108, layers 55 and 100 |
| `assets/TimGM6mb.sf2`, `assets/SoundFont-COPYRIGHT` | Original sound bank and attribution |
| `docs/SOURCES.md`, `docs/repertoire.json`, `LICENSE` | Pedagogy, provenance and licensing |
| `docs/VERIFICATION.md` | Historical verification and limitations |

### Development files
The runtime upload omitted the development tree. Tests, generators and the Debian builder were recovered from a matching local 0.1.1 runtime and adapted. Portable, RPM and AppImage scripts were reconstructed for 0.1.2. Run the Node and Python tests before building packages. Keep generated assets synchronized when changing the curriculum.

## 3. Runtime architecture
```mermaid
flowchart TD
    L[launcher.py] --> S[Loopback HTTP 127.0.0.1:17643]
    S --> UI[Chromium app window]
    UI --> A[web/app.mjs]
    C[course.json] --> A
    G[Engraved SVG] --> A
    W[Web MIDI] --> I[Normalized input]
    R[Linux raw MIDI /api/midi] --> I
    V[Virtual piano] --> I
    I --> A
    A --> E[web/engine.mjs]
    A --> P[Web Audio / local WAVs]
    A --> D[localStorage]
```
No npm dependencies or third-party Python runtime packages. Python serves `web/` and `/api/midi`; the separate `scores/` tree is for interchange and development. Preserve loopback binding and restrictive CSP. Launch from root with `python3 launcher.py` or `python3 launcher.py --serve` and open `http://127.0.0.1:17643/`. Do not run as root. Current browser profile is under XDG_DATA_HOME (or ~/.local/share)/piano-sight-reading/chromium. The fixed origin and profile preserve progress.

## 4. Data and behavioral contracts
### Curriculum and engraving
400 ordered exercises; stages 0–14; counts 12,25,25,30,25,40,30,25,30,30,30,30,20,25,23. IDs use SS-NN. Preserve stable IDs and order or provide explicit migration. Each record includes id, title, stage, level, objective, theory, prerequisites, tempo, key, fifths, beats, bars, grand, bassOnly, notes, events, ticks, firstRead, hints, modes, style, source, score, image, anchors and aspect. Notes are `{tick,duration,pitch,staff}`, with integer MIDI pitch or null for rests. Events are `{tick,pitches,duration}` grouping simultaneous onsets. Four ticks per quarter; milliseconds/tick = 60000/BPM/4. `anchors[i]` is the horizontal SVG percentage of `events[i]`. Keep all generated outputs in sync. The generator's `create()`, `xml()`, `engraving()` and `render()` operate on a common model; do not edit only the generated JSON for musical changes. MusiXTeX and PyMuPDF are generation-time tools, not runtime requirements.

### UI and lesson lifecycle
`load()` stops previous playback, selects lesson, preserves the selected practice mode across lessons (default wait), sets other defaults and cursor; `begin()` starts wait or count-in/real mode; `input()` controls pressed keys, audio and scoring; `cursor()` uses anchors; `finish()` stores results and focuses Next; `demo()` plays notes at tick-derived times; `openTheory()`/`theoryDone()` handle stage theory. Phase values: idle, wait, count, real, demo, done. Preserve timer/generation cancellation, separate pressed/hint states, and first-reading preview warnings.

### Scoring
`WaitEngine` requires fresh simultaneous MIDI/touch target pitches and accumulates mouse clicks only within the current event, records wrong notes and skips rests. In wait mode, `visibleIndex` stays on the last played event through releases and advances only on the next matching attack, while `index` tracks the next scoring target. `RealEngine` uses elapsed monotonic milliseconds, stage-dependent onset tolerance, pitch matching, durations and chord groups. Scoring and demos use playableNotes() to merge same-key unisons and end sustained notes at the next strike. The current rhythm metric is note-duration accuracy, not a complete rhythm model. Wait mode does not establish rhythmic mastery. Extend pure engine tests when changing scoring.

### MIDI
`connectMidi()` attempts `navigator.requestMIDIAccess()` first; `connectWeb()` selects connected devices and handles state changes. Automatic selection skips MIDI Through (web/midi.mjs). Without a usable Web MIDI input, while permission is pending or when the user selects ALSA, the client polls `/api/midi` approximately every 35 ms. While fallback requests are active (500 ms lease), Python `RawMidi` polls `/dev/snd/midiC*D*`; `MidiParser` parses raw messages. Endpoint returns `{devices:[{id,name}],events:[{device,bytes}]}`. `midiMessage()` decodes note on/off, zero velocity note-on and CC64; `midi()` forwards to input or sustain. Avoid duplicate input and stuck notes on backend changes/disconnects. Do not globally relax device permissions.

### Audio
`Piano` in app.mjs uses AudioContext, sample cache, gain and compressor. `init()`, `sample()`, `warm()`, `on()`, `off()`, `releasePedal()`, `silence()` and `click()` own sound behavior. Velocity threshold 78 selects sample layer. Live and demo voices are separated; sustain applies to live sound. First gesture unlocks audio. The Software piano sound checkbox stores its preference separately in `piano-sight-sound` and controls live and demo samples via pianoBus. The oscillator is metronome-only, not the piano. Sample generation uses the bundled TimGM6mb bank, 176 WAVs, two layers across 88 keys. Preserve licensing.

### Persistence
localStorage key `piano-sight-v1`: `index`, `complete`, `first`, `theory`, optional `preview` and `midi`. web/progress.mjs validates backups and legacy localStorage records. Completion requires 80% pitch and persists across weaker retries. First finished attempt is separate from later attempts; preview records whether a first-read answer was heard. Browser origin/profile changes can hide progress. Do not casually change storage schema, port, profile or IDs. Test migration before changing any of these.

## 5. Agent task routing
| Task | Read first | Also check |
| --- | --- | --- |
| Layout, keyboard proportions | index.html, style.css | app.mjs cursor/keyboard |
| Lesson flow, theory, hints | app.mjs | course.json, engine.mjs |
| Timing/scoring/chords | engine.mjs | app.mjs, engine tests |
| USB MIDI | app.mjs, launcher.py | engine decoder, parser tests |
| Audio/sustain | Piano class in app.mjs | audio generator, sample license |
| Add or revise repertoire | build_course.py | generated score/JSON/SVG, provenance, tests |
| Launch/install/platform | launcher.py, run.sh | packaging, CI, persistence |
| Verify licensing | docs/SOURCES.md | repertoire.json, LICENSE, assets copyright |

Read only relevant files first. Query the course programmatically rather than loading the entire megabyte JSON or hundreds of SVGs into context. Keep changes scoped; update this guide if contracts or paths change.

## 6. Windows port and remaining verification
Keep one shared `web/`, `scores/`, curriculum and scoring engine for Fedora and Windows. On master, run the included tests. Windows uses run.cmd, a browser-specific LOCALAPPDATA profile and Web MIDI. Only Linux advertises X-Raw-Midi on course.json. tools/build_windows.py packages the runtime and tests/test_launcher.py covers discovery and HTTP. Separate shared server lifecycle from platform-specific browser discovery, writable profile path, MIDI adapter and packaging. Do not duplicate the application by OS.

1. Launcher: support installed Chrome/Edge/Chromium-compatible executables and Windows paths. Use pathlib and subprocess argument arrays, not shell-interpolated strings. Add a Windows entry point and resolve packaged resource paths. Preserve fixed loopback origin and Linux launch behavior.
2. Data: use a user-local Windows data directory such as LOCALAPPDATA; keep writable profile separate from installed assets. Consider explicit export/import or migration if progress must move between operating systems. No cross-OS sync currently exists.
3. MIDI: test Web MIDI on target browser first. If inadequate, evaluate WinMM/Windows MIDI Services or a maintained cross-platform library behind the same normalized event contract. Linux raw ALSA fallback must remain Linux-only. Test note-off, chords, velocity, CC64, device selection, unplug/reconnect and stuck-note cleanup.
4. Audio: retain Web Audio and local sampled piano. Test Windows audio routing, release, sustain, polyphony and latency. No replacement with sine-wave piano.
5. Packaging: build a portable ZIP first, then a suitable installer and Windows CI. Evaluate bundled runtime/browser licenses, x64/ARM64 as needed, non-admin installation and signing. Keep Fedora packaging intact. No Windows EXE/MSI or hardware support is verified yet.
6. Acceptance: fresh Windows machine startup, offline use, virtual and physical MIDI, both practice modes, correct engraving/cursor/resize, theory→Next, saved progress after restart, audio, install/uninstall. Record OS/browser/device versions and distinguish simulated from physical tests.

## 7. Testing and release checklist
After restoring full source, run from root:
```sh
node --test tests/engine.test.mjs
python3 -m unittest discover -s tests -v
```
Historical baseline: 6 Node and 9 Python tests passed; not a new remote test run. Validate 400 unique IDs, stage counts, durations, score/event consistency, engraving anchors, source records and 176 sample files. Run HTTP startup smoke tests for index, engine, course, SVG, WAV, MIDI endpoint. Inspect actual GUI screenshots and test navigation, audio and persistence. Test real MIDI hardware separately.

Full-source packaging commands: `tools/build_deb.sh dist`, `tools/build_portable.sh dist`, `tools/build_rpm.sh dist` (rpmbuild required), `APPIMAGETOOL=/path/to/appimagetool tools/build_appimage.sh dist` (host Python and Chromium still required). The GitHub Actions workflow is still missing. Do not claim unrun tests or unbuilt packages as successful. Check git status, branch, remote and diff; never force-push or overwrite unrelated work. Keep secrets out of commits.

## 8. Known gaps / priorities
Static engraving and short exercises do not implement ties, slurs, repeats, triplets, beams, dynamics, articulation, pedal markings or multi-system scrolling. Wait mode skips rests and does not enforce held notes/ties. Real-time mode lacks expression scoring. Hints are stage-based rather than performance-adaptive. Curriculum is pattern-generated and needs musical/pedagogical review; Tamil Christian-inspired studies are original rather than verified traditional repertoire. Full GUI, physical MIDI, actual audio latency, Fedora desktop/PipeWire and Windows remain unverified. Linux portable and DEB builds succeeded historically; RPM/AppImage build scripts existed but actual packages were not verified. Prioritize educational quality and single-screen workflow; do not introduce unlicensed commercial music or audio.
