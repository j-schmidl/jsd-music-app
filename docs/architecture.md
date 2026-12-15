# Architecture — jsd-music-app

High-level map of how the app is put together. For project intent, brand, and
conventions see [CLAUDE.md](../CLAUDE.md); this document describes **structure and
data flow**. Keep it current — whenever you change the architecture (add a
feature/tab/game, move logic between layers, change how audio is captured or
how state is owned), update this file in the same change.

## What it is

A mobile-first, **backend-free** music-learning PWA built with **Vite + React +
TypeScript**. All audio analysis and synthesis runs in the browser via the Web
Audio API and `getUserMedia`; nothing is sent to a server. It ships as an
installable PWA and deploys as a static site to Netlify and to aiandi.de/musik/
(see Build & deploy).

## Layered structure

The codebase is deliberately split into three layers so the hard parts (music
theory, DSP) stay pure and testable, separate from React and from the browser's
audio APIs.

```
src/lib/      Pure logic — no React, no DOM, no Web Audio nodes.
              Framework-free, side-effect-free, unit-tested in isolation.
                ↑ imported by
src/hooks/    Stateful glue — owns AudioContext / getUserMedia / timers,
              React state, and lifecycle. Calls into lib/ for the real work.
                ↑ consumed by
src/components/  Presentation — renders UI, forwards user events. One
              component per file with a co-located .css.

src/App.tsx   Top-level shell: owns tab + mode state, wires hooks to components.
src/main.tsx  Entry point — mounts <App> in StrictMode.
```

The dependency rule is one-directional: `components → hooks → lib`. `lib/`
imports nothing from the layers above it, which is what lets the DSP and theory
code be validated directly in unit tests.

## Application shell (`src/App.tsx`)

`App` is the single stateful root. It holds:

- **Which tab is active** (`stimmen` / `metronom` / `loopstation` / `lernen` / `songs`) —
  switched by `<BottomNav>`. `stimmen` (the tuner) is the landing tab.
- **Tuner state**: auto/manual mode, guitar/chromatic mode, the selected
  `Tuning`, the user's custom tuning, and the pinned string. It runs the
  `usePitchDetection` hook and derives the target string from the detected
  frequency.
- **Lernen sub-navigation**: a small in-component menu/screen state machine
  (`LernenScreen`) that swaps between the learning games.

Each tab renders a feature subtree. The Metronom, Loopstation and Lernen
features are self-contained — `App` just mounts `<Metronome>` / `<Loopstation>` /
`<SongsTab>` or one of the game components and lets them own their own hooks and state.

> Adding a Lernen game: add an entry to `LERNEN_GAMES` and a render branch in
> `<main>` — no other plumbing needed (see the comment in `App.tsx`).

## Features

### Stimmen — guitar tuner (landing page)

```
mic → usePitchDetection (pitchy / McLeod) → frequency
    → App derives target via lib/tuning (nearestString | nearestNote)
    → <Tuner> needle + <Headstock> string lights
```

- **`hooks/usePitchDetection.ts`** owns the mic: `getUserMedia`, the
  `AudioContext`/analyser, device enumeration and switching, and the `pitchy`
  `PitchDetector`. It also detects a **stalled** pipeline (a silent/suspended
  capture chain) and exposes a restart path — the focus of the current branch.
- **`lib/tuning.ts`** is pure: note frequencies (A4 = 440 equal temperament),
  the tuning presets + custom-tuning persistence, and `nearestString` /
  `nearestNote` / cents math.
- **`lib/intonation.ts`** is pure: the **intonation** setting — equal
  temperament (default) or **just intonation in a chosen key**. `temperString`
  re-targets a string/note to its 5-limit ratio above the key's tonic (tonic
  stays at its equal-tempered pitch; offsets are at most ±18 cents) and records
  `offsetCents` on the `GuitarString`. `App` derives `activeTuning` (same string
  ids, tempered `freq`) from the selected `Tuning` + temperament, so detection,
  the pinned string, the headstock and the reference tones all use the tempered
  targets. Persisted under `musik-temperament`.
- Two orthogonal mode switches, both must stay: **auto vs. manual** (auto-pick
  the target string vs. pin one) and **guitar vs. chromatic** (string-based
  with a headstock vs. free 12-tone detection). See [CLAUDE.md](../CLAUDE.md) → "Tuner modes".
  The intonation setting is a third, independent switch that applies to both.
- Components: `<Tuner>` (needle/readout, uses `<TunerRoll>`; shows the just
  offset under the note), `<Headstock>` (string buttons with an offset badge),
  `<TuningSelector>`, `<IntonationSelect>`, `<CustomTuningEditor>`, `<MicButton>`
  (status + device picker), `<AutoSwitch>`.
- A `?demo` URL flag (see `useDemoFrequency` in `App.tsx`) feeds a synthetic
  swept frequency so the display can be QA'd without a mic.

### Metronom — click track + BPM finder

```
Playback:  useMetronome → Web Audio lookahead scheduler → clicks
Tap BPM:   tap timestamps → lib/bpm.bpmFromTaps
Mic BPM:   mic → useBpmDetector → lib/onset (FFT spectral-flux envelope)
                              → lib/bpm autocorrelation → tempo
```

- **`hooks/useMetronome.ts`** — sample-accurate playback using the standard Web
  Audio lookahead-scheduler pattern (a coarse timer queues clicks on the audio
  clock).
- **`lib/onset.ts`** — half-wave-rectified spectral-flux onset envelope. This
  is the **single source of truth for "how we hear beats"**: both the live mic
  detector and the offline tests call it.
- **`lib/bpm.ts`** — pure tempo logic: tap averaging, autocorrelation of the
  onset envelope, octave folding into a musical BPM range.
- **`hooks/useBpmDetector.ts`** — records a rolling audio window and runs the
  exact `estimateBpm` pipeline the tests validate.
- Component: `<Metronome>`.

### Loopstation — loop recorder with overdubs

Record a loop, then stack overdubs on it while it plays, like a pedal looper.
The first take sets the loop: **frei** (its length and tempo come from the
take; with the click on, the end snaps to the beat) or **feste Länge** (one bar
count-in, then exactly N bars, after which it plays by itself).

```
Capture:   mic → AudioWorklet (hooks/loopCaptureWorklet.js) → 2048-frame chunks
           tagged with their context frame → folded into the loop (lib/loop)
Playback:  each layer's AudioBuffer, scheduled in 0.5 s segments ahead of the
           audio clock → per-layer GainNode (mute) → master
Tempo:     ½× / 2× recount the beats; −/+ BPM time-stretches every layer
           (lib/timeStretch, WSOLA) from an unstretched copy
Persist:   IndexedDB `musik-loopstation` (lib/loopStorage); WAV via lib/wav
```

- **Time base**: everything is counted in `AudioContext` frames. A captured
  sample lands at `mod(frame − input latency − anchor, length)`; playback is
  scheduled `outputLatency + baseLatency` ahead, so an overdub lines up with what
  the player heard. What the browser does not report is covered by the
  **Latenz** setting, which **Kalibrieren** measures: six clicks through the
  speaker, their round trip found in the mic signal (`measureRoundTrip`).
- **`lib/loop.ts`** (pure) — capture windows (`captureGain`: a short pre-roll
  with a 4 ms fade-in, then the **Ausklang** tail, held and cosine-faded),
  `foldChunk` (folds audio circularly, so whatever rings past the end lands on
  the start), `mixLayers`, tempo helpers (`loopFrames`, `tempoForLoop`,
  `rescaleBeats`), the click sound, `measureRoundTrip` and the settings model.
- **`lib/timeStretch.ts`** (pure) — circular WSOLA, so all layers stay aligned
  when the tempo changes. **`lib/loopStorage.ts`** — saved loops in IndexedDB
  (a small meta store for the list, the audio in a second store).
- **`hooks/loopEngine.ts`** — the `LoopEngine` class owns the `AudioContext`,
  the mic, the capture node, the segment scheduler, the beat clock (count-in,
  click), takes and overdubs, tempo changes and calibration. It is a
  **module-level singleton**, so the loop survives tab switches: leaving the tab
  calls `suspend()` (stops playback, releases the mic, closes the context; the
  loop stays). React reads it through `subscribe`/`getView`
  (`useSyncExternalStore`); the playhead is polled per frame via
  `getPosition()` without re-rendering.
- **`hooks/loopCapture.ts`** loads the worklet, which ships as its own file and
  is never inlined (`build.assetsInlineLimit` in `vite.config.ts`), so a strict
  CSP (`script-src 'self'`) can load it. **`hooks/useLoopStation.ts`** binds the
  engine to React: settings (`musik-loopstation-settings`), the saved-loop list,
  the mic picker and the exports.
- Components: `<Loopstation>` (main button, transport, tempo, Einstellungen),
  `<LoopBar>` (rAF-driven bar with count-in, end marker, ring-out region and
  bar/beat readout; mirrors the output level onto `data-out-level` for E2E),
  `<LoopLayers>` (per layer: waveform, mute, WAV, delete), `<SavedLoops>`,
  `<Waveform>` (static canvas peaks) and `<LiveWaveform>` (the live input
  oscilloscope "Ausschlag", reading `readInputWave()` on its own rAF and
  mirroring its peak onto `data-level`).
- The tuner's mic (`usePitchDetection`) runs only while the Stimmen tab is
  open, so the tuner and the Loopstation never hold the mic at the same time.
  Both sides count their starts (`genRef`, `micGen`): a start still waiting on
  `getUserMedia` when the tab is left closes the stream it gets. `openMic` also
  closes the stream when a later step fails, such as loading the worklet.

### Songs — Songs (song book) and Griffe (chord library)

```
SongsTab (segmented control Songs | Griffe, persisted)
  ├─ SongsPanel      three screens of one panel: list → editor → song view
  │    ├─ SongList / SongEditor (preview) / SongView (toolbar, chord strip)
  │    ├─ SongSheet     shared renderer (preview: text, view: chord buttons)
  │    ├─ ChordSheet    bottom sheet: ChordDiagram + pager + "Anhören"
  │    └─ lib/songSheet (parser) · lib/songView (pure view helpers) · lib/songStorage (IndexedDB)
  └─ ChordLibrary    root picker + type picker + search + pager + "Anhören"
        ├─ ChordDiagram (SVG, size lg)       ← lib/chordDiagram (geometry, aria label)
        ├─ lib/chordLibrary: parseChordSymbol, entryFor, voicingsFor (lazy data)
        └─ lib/guitarStrum + lib/tone (strum playback)
```

- **`<SongsTab>`** — the fifth tab. A `role="tablist"` segmented control switches
  between "Songs" (`<SongsPanel>`) and "Griffe" (`<ChordLibrary>`); the last
  segment is stored under `musik-songs-settings` and the tab opens on "Songs"
  by default.
- **`lib/chordLibrary.ts`** — chord-symbol parsing and formatting, the suffix
  catalog for the pickers and `voicingsFor(symbol)`, which `import()`s
  `src/data/guitarChords.ts` (generated from chords-db, ~250 kB) on first use, so
  the data is its own Vite chunk and not part of the entry bundle.
- **`<ChordLibrary>`** — the chosen chord is one `query` symbol; pickers write it
  (`entrySymbol`), the search field writes it when the text parses
  (`parseChordSymbol`, so "H7" reads as B7) or on Enter/blur for the "kein
  Akkordsymbol" message. Highlights, heading and voicings are derived from it;
  a `Loaded {query, result}` record gives the loading state without a
  setState-in-effect. Results: `exact`, `bass-hint` (voicings of the chord
  without the bass note plus a hint line) or `none` (German message).
- **`lib/guitarStrum.ts`** — pure: voicing → MIDI in standard tuning
  (absolute fret = fret + baseFret − 1, muted strings skipped) → Hz. The
  component plays them with `playFrequency` from `lib/tone`, the first string
  inside the tap (iOS gesture rule) and the rest on 40 ms timers.
- **`ChordDiagramVoicing`** (`lib/chordDiagram.ts`) is an alias of the data
  module's `GuitarVoicing` (type-only import, the data stays lazy).

#### Song book

The owner pastes chord sheets (chords above the lyrics as copied from a website,
or ChordPro); the app never fetches songs. They live only in IndexedDB on the
device.

- **`lib/songSheet.ts`** — the parser (`parseSongSheet`, `transposeSong`,
  `songChords`, `layoutChords`): text → `Song` of sections and lines
  (`pair | chords | lyrics | tab | comment | empty`) with chord columns.
- **`lib/songStorage.ts`** — database `musik-songs` (version 1), store `songs`
  (keyPath `id`). A `SongRecord` holds title, artist, the pasted `text`
  verbatim, `format`/`notation` (`auto` or forced) and the per-song
  `view: {transpose, capo?, fontSize, scrollSpeed}`. Export is ONE JSON file
  (`{kind: 'jsd-songbook', version: 1, songs}`), so text and view settings
  round-trip; it is a user download (Blob + `a[download]`), not a served file.
  "Teilen" (share sheet with the file) appears only when `navigator.canShare`
  accepts files. Import validates every entry (`parseSongRecord` clamps the view
  settings), skips ids that already exist and reports added / duplicate /
  unusable counts. Defaults, validation, bundle and duplicate logic are pure and
  unit-tested; the IndexedDB part is covered by the E2E spec.
- **`lib/songView.ts`** — pure helpers of the view: `shapesFor` (capo rule),
  `rowSegments` (a chord row as pad + chord, through `layoutChords`),
  `stepView` limits, `songHead` (editor preview), `describeSong` (info line).
- **Capo rule:** the sheet shows the chords as they sound; with capo n the shown
  shapes are `transposeSong(song, transpose − n)`, labelled "Capo n".
- **`<SongSheet>`** — monospace (Space Mono) sheet. Lines never wrap, because a
  wrapped line tears a chord from its syllable; the whole sheet is one block that
  scrolls sideways, so all lines keep their alignment. A chord is a `<button>`
  whose padding gives a ≥44 px tap area and whose equal negative margin gives
  the space back, so it keeps its column and the rows do not grow. Without
  `onChord` (editor preview) chords are plain text.
- **`<SongView>`** — chord strip (`songChords` of the displayed song),
  bottom toolbar (transpose, auto-scroll, a "more" row for capo, tempo and font
  size), and `<ChordSheet>`. Every change goes up through `onViewChange` and is
  saved per song. The toolbar is `position: fixed`, because `.app` has
  `overflow: hidden` (sticky does not work inside it, and the tab bar is not
  pinned on long pages either); while the view is open `html.song-view-open`
  adds bottom padding to `.app`, so the tab bar at the end of the page is not
  covered. `hooks/useAutoScroll` scrolls the window from
  requestAnimationFrame with a float position and picks up manual scrolling;
  `hooks/useWakeLock` holds a screen wake lock while scrolling (feature-detected,
  re-requested on `visibilitychange`, released on pause and unmount).
  `hooks/useStrum` is the strum playback shared with `<ChordLibrary>`.

### Lernen — music-theory games

```
ScaleGame (shared engine) ← config ← MajorScales / MinorScales
ChordGame
KeyChords (explainer, no scoring)
ChordVariations (build → quiz → done, C major only)
        ↑ all built on pure theory in lib/scales + lib/chords + lib/keyChords + lib/chordVariations
        ↑ note playback via lib/tone (Web Audio synth)
```

- **`lib/scales.ts`** / **`lib/chords.ts`** — pure music theory (correct note
  spelling, scale/chord construction, enharmonic comparison). `chords.ts` also
  owns the chord game's difficulty tiers (`leicht`/`mittel`/`schwer` →
  `chordTypesFor`), which limit the chord types a round can draw from.
- **`lib/keyChords.ts`** — the diatonic chords of a key: `diatonicChords(tonic,
mode)` stacks thirds from the major / natural-minor scale into the seven
  Stufenakkorde (degree, roman numeral, function, key-correct spelling), plus a
  few common progressions. Rendered by `<KeyChords>` ("Akkorde nach Tonart"),
  which persists its key under `musik-keychords-settings`.
- **`lib/chordVariations.ts`** — content and helpers for "Akkord-Varianten": the
  seven build steps as data (`BUILD_STEPS`: Dm, G, Dsus4, Dsus2, Dm7, D7sus4, G7),
  the selection helpers (`toggleNote`, `degreeChips`, `describeSelection`,
  `wrongFeedback`), a locally defined `7sus4` chord type (deliberately not in
  `CHORD_TYPES`, which would change the ChordGame levels), and the curated
  in-key / out-of-key quiz pools with `pickQuiz(rng, n)`. Rendered by
  `<ChordVariations>`, a three-phase screen (`data-phase` build / quiz / done)
  with no persisted state.
- **`lib/tone.ts`** — a tiny Web Audio synth that plays a "plink" per note;
  lazy-creates one `AudioContext` (iOS requires creation inside a gesture).
- **`components/ScaleGame.tsx`** is a configurable game engine; `MajorScales`
  and `MinorScales` are thin wrappers passing a config. `ChordGame` is its own
  component. `<Piano>` is a shared input surface.

## Cross-cutting concerns

- **Theme** — `lib/theme.ts` (tokens + storage key), `hooks/useTheme.ts`,
  `<ThemeToggle>`. Dark by default; the initial theme is applied by
  `public/theme-init.js` (a blocking script file, not inline, because of the CSP)
  before React mounts to avoid a flash. See
  [CLAUDE.md](../CLAUDE.md) → "Theme".
- **Branding/background** — `<Wordmark>`, `<WaveBackground>` (inlines the
  Markensystem SVGs from `public/waves/`). All colors come from CSS custom
  properties in `src/App.css`, never hardcoded in components.
- **PWA** — `vite-plugin-pwa` (config in `vite.config.ts`) generates the
  service worker + manifest; `<UpdatePrompt>` surfaces the "new version"
  prompt. Set `DISABLE_PWA=1` during local dev to avoid stale SW caches. The
  base path, and with it the SW scope and the manifest's `start_url`, comes from
  `BASE_PATH` (default `/`).
- **Fonts** — self-hosted via `@fontsource` (latin subset, imported in
  `src/main.tsx`), so no request leaves the site.

## Audio API ownership (the thing to get right)

All Web Audio / `getUserMedia` lifecycle lives in **hooks**, never in `lib/` or
components. Each audio entry point owns its own `AudioContext`:

| Hook / module       | Captures mic? | Produces sound? | Purpose             |
| ------------------- | ------------- | --------------- | ------------------- |
| `usePitchDetection` | yes           | no              | tuner pitch         |
| `useBpmDetector`    | yes           | no              | mic tempo detection |
| `useMetronome`      | no            | yes             | click playback      |
| `loopEngine`        | yes           | yes             | Loopstation         |
| `lib/tone`          | no            | yes             | game note playback  |

`hooks/useMicDevices.ts` is a small **shared** helper (not an audio entry point):
it owns `enumerateDevices` + the OS `devicechange` listener and feeds the
`<MicButton>` picker for both `usePitchDetection` and the Loopstation.

When touching audio, keep capture/scheduling logic in the hook and any pure
math (frequency, cents, onset, tempo, mixing) down in `lib/` so it stays testable.

## Testing

- **Vitest** (`src/**/*.test.ts`) — co-located unit tests for the pure `lib/`
  layer: `tuning`, `intonation`, `scales`, `chords`, `keyChords`, `chordVariations`, `tone`, `bpm`,
  `onset`, `loop`, `timeStretch`, `wav`, `waveform`. The onset/bpm
  tests decode **real WAV excerpts** in `tests/fixtures/audio/`
  (`<bpm>bpm-<timbre>.wav`) and assert detected tempo to within ±3 BPM — so the
  exact algorithm that runs live is the one under test.
- **Playwright** (`tests/e2e/`) — `mobile-chromium` only, at a Pixel 7 viewport.
  Covers shell, nav, theme, tuner mode switching, metronome, and the scale/chord
  games. The tuner/metronome mic paths stop at `getUserMedia`, but the
  **Loopstation** is exercised end-to-end: Chromium is launched with a **fake
  mic** fed a looping sine (`tests/fixtures/fake-mic-sine.wav`, see
  `playwright.config.ts`), so take, overdub, mute, the counted fixed-length take,
  tempo changes and saving/loading are asserted headless via the output level
  (`data-out-level`).
- **Pre-commit hook** (`scripts/git-hooks/`, wired via `core.hooksPath` by the
  `prepare` npm script) runs Prettier, ESLint, and Stylelint on every commit
  (plus a gitleaks secret scan when installed), and runs the unit suite when a
  commit touches the metronome feature. Bypass with `--no-verify`.
- **CI** (`.github/workflows/ci.yml`) is the non-bypassable mirror of the hook:
  on every push/PR it runs format + lint + CSS-lint, the build/type-check, the
  unit suite, and Playwright E2E, plus **gitleaks** (secrets) and **Trivy**
  (deps/misconfig, report-only). The hook shortens the loop; CI is the gate.

## Build & deploy

- Vite build (`npm run build` → `tsc -b && vite build`) emits a static bundle to
  `dist/`.
- Deployed to **Netlify** (`netlify.toml`): static publish of `dist/` with an
  SPA `/* → /index.html` redirect.
- **aiandi.de/musik/**: `npm run build:aiandi` builds with base `/musik/`. On
  every push to main, `.github/workflows/aiandi-dist.yml` appends that build as
  one commit to the `aiandi-dist` branch: the folder `aiandi-dist/` plus
  `aiandi-dist/SOURCE` (the main commit it was built from). aiandi.de's build
  pins a commit of that branch and copies only the folder, so a new version goes
  live there through a PR in the aiandi.de repo. The branch is never
  force-pushed; only the workflow writes to it. npm runs only in the
  workflow's `build` job, whose token can only read; the `publish` job holds
  the write token and runs no npm, so dependency code never sees a token that
  can push.
- aiandi.de serves `/musik/**` with a strict CSP (`default-src 'self'`,
  `script-src 'self'`, `style-src 'self'`, no other hosts) and
  `Permissions-Policy: microphone=(self)`, on an origin shared with other apps.
  Hence no inline scripts, styles or event handlers in `index.html`, worklets
  ship as files (never inlined as `data:` URLs), asset URLs use
  `import.meta.env.BASE_URL`, and every storage key starts with `musik-`.
- No backend, no database, no environment secrets.
