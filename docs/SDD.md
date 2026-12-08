# Software Design Document (SDD): FourierDraw — v2

> **Revision note.** v2 supersedes the original SDD (v1). It keeps the v1 goals and architecture
> and fixes a math defect in Dual X/Y mode, a frame-rate-dependent time model and an
> accumulating trail model. It also adds a pen-up path model and records the scope decisions
> made in the design review of 2026-12-08. Every change is listed in §12 *Decision Log*.

---

## 1. Project Overview

**FourierDraw** is a 100% client-side web application that turns any user-provided shape (a pasted raster
image, an uploaded SVG, or a freehand drawing) into an interactive Fourier epicycle animation.

### Core Objectives
* **Zero backend:** image processing, contour extraction, Fourier transforms, video export and share links all run
  locally in the browser. Images never leave the device.
* **Dual visualization modes:** **Dual X/Y epicycles** (two chains projecting onto an intersection point) and
  **Complex 1D epicycles** (a single chain drawing the shape directly).
* **Interactive exploration:** real-time control of the number of epicycles *N*, speed, zoom/pan and raster
  threshold, without recomputing anything that did not change.
* **Aesthetic:** clean, dark, Manim-inspired visual style suitable for a portfolio showcase.

### Scope
* **Platform:** desktop browsers (current Chrome, Edge, Firefox, Safari). On phones and tablets the app must load and
  animate without breaking, but touch UX is **not** optimized in v1.
* **Non-goals (v1):** mobile-first UI, edge detection for photographs (Sobel/Canny), backend or short-link service,
  light theme, audio.

---

## 2. Tech Stack & Architectural Constraints
* **Build & framework:** Vite + React 19 + TypeScript (`strict: true`)
* **Package manager:** pnpm
* **Styling & UI:** Tailwind CSS v4 + shadcn/ui
* **State management:** Zustand
* **Rendering:** native HTML5 Canvas 2D API
* **Video export:** WebCodecs `VideoEncoder` + [`mediabunny`](https://mediabunny.dev) muxer (MP4, WebM fallback)
* **Testing:** Vitest
* **Hosting:** GitHub Pages, deployed by GitHub Actions

### Engineering Principles
* **Clean architecture and SOLID:** keep pure math/domain logic, image processing, Canvas rendering and React UI
  strictly separate.
* **Strict English naming:** all files, identifiers, comments and UI labels are in English.
* **No React outside UI:** `src/domain/`, `src/processing/`, `src/renderer/` and `src/export/` have no dependency
  on React.
* **Pure core, thin adapters:** domain and processing algorithms are pure functions on plain data
  (`Point2D[]`, `RasterImage = { width, height, data }`), so Vitest can test them without a DOM. Browser APIs
  (`createImageBitmap`, `OffscreenCanvas`, `SVGGeometryElement`) live only in small adapter modules.
* **No per-frame React renders:** the animation clock `t` is **not** in the Zustand store. `CanvasEngine` reads
  parameters via `store.getState()` / `store.subscribe()` and owns its own clock.

---

## 3. Directory Structure

```text
src/
├── domain/                     # Pure TypeScript, no DOM, fully unit-tested
│   ├── types.ts                # Point2D, RawPath, SampledPath, Epicycle, Spectrum, RenderMode…
│   ├── constants.ts            # SAMPLE_COUNT (M), LOOP_SECONDS, TRAIL_RESOLUTION…
│   ├── geometry.ts             # Distances, polyline length, bounds
│   ├── fft.ts                  # Radix-2 FFT/IFFT + naive DFT (test oracle)
│   ├── spectrum.ts             # Complex & Dual X/Y spectra (one complex FFT), sorting
│   ├── reconstruct.ts          # N-selection, chain evaluation at t, trail curve via masked IFFT
│   ├── pathJoin.ts             # Pen-up joining: ordering fragments, travel segments
│   ├── resample.ts             # Arc-length resampling (with pen mask), centering, normalization
│   ├── pipeline.ts             # RawPath[] -> SampledPath (join, resample, normalize)
│   ├── smoothing.ts            # Gaussian smoothing along a polyline (de-staircasing pixel contours)
│   ├── formula.ts              # Explicit series (y up), display formatting, LaTeX and Desmos export
│   └── shareCodec.ts           # SampledPath <-> compact URL-safe string, share hash
├── processing/                 # Input -> RawPath[] pipelines
│   ├── raster/
│   │   ├── grayscale.ts        # Luminance + Otsu threshold (pure)
│   │   ├── binarize.ts         # Threshold + invert -> BinaryImage (pure)
│   │   ├── mooreTracer.ts      # Moore-neighbor contour tracing, outer + holes (pure)
│   │   ├── skeleton.ts         # Zhang-Suen thinning + skeleton graph walk (pure)
│   │   └── rasterPipeline.ts   # Orchestrates silhouette / lines interpretations (pure)
│   ├── svg/
│   │   ├── svgParser.ts        # DOMParser + mount hidden <svg>, sample SVGGeometryElements (adapter)
│   │   └── subpaths.ts         # Split path data into subpaths (pure)
│   ├── freehand.ts             # Stroke capture filtering (pure)
│   └── imageDecode.ts          # Blob -> downscaled RasterImage (adapter)
├── renderer/                   # Imperative Canvas 2D engine, no React
│   ├── CanvasEngine.ts         # rAF loop, clock, DPR, ResizeObserver, camera, freehand drafts
│   ├── camera.ts               # Pan/zoom/fit math, world <-> screen transform
│   ├── layout.ts               # Scene layout for complex and dual-xy modes
│   ├── scene.ts                # prepareScene (cached per shape/mode/N) + renderScene (live & export)
│   ├── theme.ts                # Shared palette and fonts
│   ├── drawEpicycles.ts        # Circles, radius vectors, projection lines, pen
│   ├── drawTrail.ts            # Trail prefix, pen-up gaps, comet head, ghost of original, drafts
│   ├── drawOverlay.ts          # N readout + leading numeric terms (drawn on canvas -> included in export)
│   └── drawSpectrum.ts         # Amplitude spectrum bar chart (used by SpectrumChart component)
├── export/
│   └── videoExporter.ts        # Offline frame-by-frame WebCodecs render -> MP4/WebM
├── store/
│   ├── fourierStore.ts         # Vanilla Zustand store (no React; injected into CanvasEngine)
│   └── useFourierStore.ts      # React binding
├── app/                        # Use-case actions wiring store, processing and engine (no JSX)
│   ├── actions.ts              # Presets, drawing commit/undo/cancel, dev "copy as preset"
│   ├── inputActions.ts         # File/paste/drop loading, debounced raster parameters
│   ├── shareActions.ts         # Share link create/apply
│   ├── formulaActions.ts       # Copy the formula for Desmos / LaTeX
│   ├── exportActions.ts        # Export orchestration + download
│   ├── bootstrap.ts            # Share link or default preset on start
│   └── engineRegistry.ts       # Access to the mounted CanvasEngine
├── presets/
│   ├── defaultPaths.ts         # Preset registry (lazy-loaded data)
│   └── data/                   # Generated preset point data (scripts/ extracts them)
└── components/
    ├── CanvasViewport.tsx      # <canvas> mount, pointer/wheel input (view/draw)
    ├── ControlPanel.tsx        # Collapsible glass panel
    ├── RasterSection.tsx       # Threshold / invert / interpretation / min fragment size
    ├── ExportSection.tsx       # Formula toggle, share link, export with progress
    ├── FormulaPanel.tsx        # Floating window with the full live formula + copy buttons
    ├── InputModeBar.tsx        # View | Draw | Upload | Presets
    ├── SpectrumChart.tsx       # Wraps drawSpectrum on a small canvas
    ├── EmptyHint.tsx           # Dismissable hint overlay
    ├── useGlobalInput.ts       # Global paste + page-wide drag & drop
    └── useKeyboardShortcuts.ts
```

---

## 4. Domain Model & Mathematical Specification

### 4.1 Core Types (`src/domain/types.ts`)
```ts
export interface Point2D { x: number; y: number }

/** One input fragment before resampling: a stroke, an SVG subpath, or a traced contour. */
export interface RawPath {
  points: Point2D[];
  closed: boolean;            // true for contours / SVG subpaths ending in Z
}

/** The single closed loop that the Fourier transform consumes. */
export interface SampledPath {
  points: Point2D[];          // exactly M points, uniform by arc length, centered, normalized
  penDown: Uint8Array;        // length M; 1 = visible ink, 0 = hidden travel segment
}

export interface Epicycle {
  freq: number;               // integer k; negative allowed in complex mode
  amp: number;                // radius
  phase: number;              // radians
}

export type RenderMode = 'dual-xy' | 'complex';

export interface Spectrum {
  complex: Epicycle[];        // sorted by amp desc, DC and Nyquist excluded (M - 2 terms)
  dualX: Epicycle[];          // sorted by amp desc, k = 1..M/2-1 (M/2 - 1 terms)
  dualY: Epicycle[];
  dc: Point2D;                // ~(0,0) after centering; kept for exact reconstruction
}
```
**Both spectra are computed together** whenever the `SampledPath` changes, so switching modes recomputes nothing.

### 4.2 Pen-up Path Model (`src/domain/pathJoin.ts`)
Every input becomes `RawPath[]`, which is joined into **one closed loop**:
1. **Order fragments** greedily: start with the longest fragment, then repeatedly pick the fragment whose
   nearest entry point is closest to the current exit point. An open fragment may be entered from either end
   (reverse if needed); a closed fragment may be entered at any vertex (rotate it).
2. **Insert travel segments** (straight lines) between consecutive fragments and from the last fragment back to
   the start. Their samples get `penDown = 0`.
3. A single open stroke therefore becomes "stroke + hidden return segment".

Travel segments take part in arc-length resampling like ink does, so the epicycles move through them smoothly.
The trail simply isn't painted where `penDown = 0`. Gibbs ringing near the joins remains visible at low *N*.
This is accepted as an honest property of Fourier series.

### 4.3 Resampling & Normalization (`src/domain/resample.ts`)
1. **Uniform arc-length resampling** of the joined loop to **M = 1024** points (`SAMPLE_COUNT`, a power of
   two, fixed and not exposed in the UI). Each output sample inherits `penDown` from the segment it falls on.
2. **Centering on the mean** of the resampled points, which makes the DC term exactly 0 so it never occupies
   an epicycle slot.
3. **Normalization:** uniform scale so that `max(|x|, |y|) = 1`.

Pixel-traced contours are smoothed (`smoothing.ts`, Gaussian along the polyline, σ ≈ 1.5 px) **before**
resampling, so high *N* does not reproduce the pixel staircase.

### 4.4 Fourier Transforms (`src/domain/fft.ts`, `src/domain/spectrum.ts`)
All transforms use the normalization
$$C_k = \frac{1}{M}\sum_{n=0}^{M-1} s[n]\, e^{-i\frac{2\pi}{M}kn}$$
computed with a radix-2 FFT (M is a power of two). A naive O(M²) DFT is kept as the test oracle.

**Mode B: Complex 1D (`complex`).** Use $z[n] = x[n] + i\,y[n]$. Map $k > M/2$ to $k - M$. Drop DC (0 after
centering) and the Nyquist bin $k = M/2$ (direction-ambiguous; ≈0 for a smooth curve). Result: **M − 2**
epicycles with $k \in \{\pm1,\dots,\pm(M/2-1)\}$:
$$z(t) = \sum_k |C_k|\, e^{i(kt + \arg C_k)}$$

**Mode A: Dual X/Y (`dual-xy`) — half spectrum (fixes v1).** v1 kept all $M$ bins of a real signal and drew
the Y chain with $\sin$. That is wrong in two ways. Bins $k$ and $M-k$ are complex conjugates with equal
amplitude, so between samples and after truncation the $(M-k)$ term adds high-frequency oscillation. And for a
real signal, $\sum \text{amp}\cdot\sin(\cdot)$ is ≈0 at the sample points. v2 uses the one-sided spectrum
$k = 1,\dots,M/2-1$ with doubled amplitude:
$$x(t) = \sum_{k=1}^{M/2-1} 2|X_k|\cos(kt + \arg X_k),\qquad y(t) = \sum_{k=1}^{M/2-1} 2|Y_k|\cos(kt + \arg Y_k)$$
Each chain is a sequence of phasors $2|X_k|\,e^{i(kt+\arg X_k)}$:
* the **X chain** is drawn as-is, and its tip's **horizontal** coordinate equals $x(t)$;
* the **Y chain** is rotated by $+\pi/2$ (each phasor multiplied by $i$, with the sign adjusted for the
  canvas y-down axis), so its tip's **vertical** coordinate equals $y(t)$.

**Sorting.** Every epicycle list is sorted by `amp` descending.

### 4.5 Meaning of *N*
*N* is the **total number of circles on screen**, the same in both modes, $1 \le N \le M-2 = 1022$:
* `complex`: the first *N* terms of `spectrum.complex`;
* `dual-xy`: the first $\lceil N/2\rceil$ terms of `dualX` and the first $\lfloor N/2\rfloor$ terms of `dualY`.

Switching modes keeps *N*. The two modes then show the same number of circles at comparable detail (complex
with *N* terms ≈ dual with *N/2* per chain). Changing *N* never recomputes a transform.

### 4.6 Time Model
The clock is driven by **real time**, independent of *M* and of the display refresh rate:
$$t \mathrel{+}= 2\pi \cdot \text{speed} \cdot \frac{\Delta t_\text{real}}{\texttt{LOOP\_SECONDS}},\qquad \texttt{LOOP\_SECONDS}=12$$
$\Delta t_\text{real}$ comes from the `requestAnimationFrame` timestamp, clamped to ≤ 100 ms so a backgrounded tab
doesn't jump. `speed ∈ [0.1, 5]`. Because the reconstruction is band-limited (§4.4), it is valid for any real $t$.

### 4.7 Trail Model (derived, not accumulated)
The trail is a **pure function of (spectrum, N, t)**, not a buffer of past tip positions:
* For the current *N*, the full reconstructed loop is computed as the **inverse FFT of the spectrum masked to
  the *N* selected coefficients**, zero-padded to `TRAIL_RESOLUTION = 4·M` points. Cost is O(R log R), well under
  1 ms. It is recomputed only when *N* or the shape changes, so dragging the *N* slider redraws the whole
  trail instantly.
* The renderer draws the prefix of that curve for $[0, t]$ and skips spans whose `penDown = 0` (the mask is
  upsampled from M to R).
* **After the first full loop the completed shape stays on screen**, and the pen keeps going over it with a
  brighter, thicker "comet" head (the last ~8% of the loop, fading). The clock wraps with $t \bmod 2\pi$.
* **Ghost of the original** (toggle, default on): the input `SampledPath` (ink spans only) is drawn underneath
  as a faint line, so the approximation error is visible as *N* changes.

---

### 4.8 Explicit Formula (`src/domain/formula.ts`)
The formula is shown in the usual math convention, **y axis up** (the canvas is y-down), with t ∈ [0, 2π) and
the shape scaled to [−1, 1]:
* `complex`: $z(t) = \sum_k A_k e^{i(kt + \varphi_k)}$. Mirroring y conjugates the curve, so each screen term
  $(k, \varphi)$ is shown as $(-k, -\varphi)$, and the sign of *k* matches the visible direction of rotation.
* `dual-xy`: $x(t) = \sum A_k\cos(kt + \varphi_k)$, $y(t) = \sum B_k\cos(kt + \psi_k)$ with $\psi = \varphi_{screen} + \pi$.
* The DC offset is shown only if it is more than rounding noise (the shape is mean-centered).
* **LaTeX export:** an amsmath `aligned` block, four terms per line, 4 significant digits.
* **Desmos export:** one parametric expression in 2πt, so Desmos' default range 0 ≤ t ≤ 1 draws one loop.
  Up to `DESMOS_EXPLICIT_MAX_TERMS = 150` terms per coordinate it is an explicit sum. Above that it is
  $\operatorname{total}(A\cos(2\pi t\cdot K + P))$ over inline lists, because Desmos rejects explicit sums of a few
  hundred terms (measured: 700 per coordinate parsed, 701 did not). The list form takes all 1022 terms (≈50 KB).
* Tests evaluate the formula and the parsed-back Desmos string against `evaluatePen` (with y negated).

---

## 5. Input Pipelines (`src/processing/`)
All pipelines output `RawPath[]` → `pathJoin` → `resample` → `spectrum`. The app keeps the **source** (strokes,
SVG text, or decoded `RasterImage` + raster parameters), so a parameter change re-runs only the stages after it.

### 5.1 Freehand Drawing (`freehand.ts`)
* Active only in **Draw** mode (§7.2). Each pointer stroke becomes an open `RawPath`.
* Ignore points closer than **2 screen px** to the previous point. Points are stored in world coordinates.
* Strokes accumulate. **Animate** (button or `Enter`) commits them, `Ctrl+Z` removes the last stroke, and `Esc`
  cancels and restores the previous shape.

### 5.2 SVG Import (`svg/svgParser.ts`)
* Parse with `DOMParser`, then mount the SVG in a hidden, off-screen `<svg>` so that `getCTM()` works.
* Sample **every `SVGGeometryElement`** (`path`, `polygon`, `polyline`, `rect`, `circle`, `ellipse`, `line`) via
  `getTotalLength()` / `getPointAtLength()`, and apply each element's transform matrix.
* Split each `d` attribute into **subpaths** first (`subpaths.ts`). Each subpath becomes its own `RawPath`
  (`closed` if it ends in `Z`), so subpath jumps become pen-up travel instead of silent discontinuities.
* `<text>`, `<image>` and `<use>` are ignored in v1.

### 5.3 Raster Import — PNG/JPG (`raster/*`)
Triggered by global paste (`Ctrl+V`), drag & drop, or the Upload button.
1. **Decode and downscale** (`imageDecode.ts`): max dimension 512 px, aspect ratio preserved.
2. **Grayscale** → luminance. The default threshold comes from **Otsu's method**. The user can adjust it
   (0–255) and toggle **invert**.
3. **Interpretation** (user choice, default *Silhouette*):
   * **Silhouette:** Moore-neighbor tracing of **all** outer contours and holes whose area is ≥ the
     *min fragment size* (default 0.1% of the image area). Each contour is a closed `RawPath`.
   * **Lines:** Zhang-Suen thinning, then the skeleton graph is walked into polylines (from endpoints first, then
     the remaining cycles) and spurs shorter than 6 px are pruned. Meant for line art and signatures, which
     *Silhouette* would turn into double outlines.
4. Fragments are joined with pen-up travel (§4.2).
5. **Live adjustment:** threshold, invert, interpretation and min-size changes re-run steps 2–4 debounced
   (~50 ms) on the main thread. Move to a Web Worker only if profiling shows > 50 ms per run.

Edge detection for photos (Sobel/Canny) is deferred (non-goal v1).

---

## 6. Rendering Engine (`src/renderer/`)

### 6.1 Lifecycle & Performance
* `requestAnimationFrame` loop owned by `CanvasEngine`. `ResizeObserver` + `devicePixelRatio` scaling.
* Per frame: evaluate the visible chain(s) at `t` (at most 1022 phasors), draw circles (skip those below 0.5 px
  on screen), radius vectors, trail prefix, overlay.
* Glow is drawn as a wide translucent stroke under a thin bright stroke, **not** with `shadowBlur` (too slow on
  long paths).
* **Static layer cache** (`staticLayer.ts`): the ghost and the completed trail (≈4096 stroked segments) only change
  with shape, *N*, camera or size, so they are painted once to an off-screen canvas and blitted each frame. This took
  a 2×-DPR frame at *N* = 1022 from ~13 ms down to ~4 ms. The cache is skipped while *Follow pen* moves the camera.
* Budget: ≥ 55 FPS at *N* = 1022 on a mid-range laptop.

### 6.2 Camera (`camera.ts`)
* **Fit-to-scene** whenever the shape or the mode changes.
* `Viewport.insetLeft` / `insetRight` exclude the Formula window and the control panel from fitting and
  centering, as long as at least 400 px of canvas remains between them.
* View mode: left-drag pans, the wheel zooms around the cursor, and double-click resets to fit.
* **Follow pen** (toggle, complex mode only): the camera tracks the chain tip at the current zoom.

### 6.3 Visual Layout (`layout.ts`)
* **Background:** `#0b0f14`.
* **`complex`:** a single chain centered in the viewport. Circles are translucent cyan/slate, radius vectors are
  brighter white/cyan, and the trail is accent coral `#f97316`.
* **`dual-xy`:** the X chain sits above the drawing area (centered horizontally on it) and the Y chain sits to its
  left (centered vertically). Dashed projection lines run from each tip to the intersection point, which draws
  the trail. Chain anchor offsets come from each chain's **reach computed once per shape** (not per *N*), so the
  layout doesn't jump while *N* changes.
* **Overlay** (`drawOverlay.ts`, on canvas so it is included in exports): `N = 150 / 1022` and the leading
  terms of the explicit series with real coefficients (§4.8), e.g.
  `z(t) = 0.225 e^{i(t + 2.06)} + 0.209 e^{i(−t + 0.95)} + 0.193 e^{i(2t + 0.55)} + …  200 terms`
  (dual: an x(t) line and a y(t) line). At most 3 terms per line (all of them when there are ≤ 4). Terms that
  do not fit beside the control panel are dropped. Rendered with plain canvas text, with no KaTeX dependency.

---

## 7. State, UI & Interaction

### 7.1 Zustand Store (`useFourierStore.ts`)
```ts
interface FourierStore {
  // source & derived data
  source: InputSource | null;        // { kind: 'freehand', strokes } | { kind: 'svg', text }
                                     // | { kind: 'raster', image, params } | { kind: 'preset', id }
                                     // | { kind: 'shared', path }
  sampledPath: SampledPath | null;
  spectrum: Spectrum | null;

  // view parameters
  mode: RenderMode;
  epicycleCount: number;             // N, 1..M-2
  speed: number;                     // 0.1..5
  isPlaying: boolean;
  showCircles: boolean;
  showGhost: boolean;                // default true
  followPen: boolean;
  interaction: 'view' | 'draw';

  // raster parameters (visible only for raster sources)
  rasterParams: { threshold: number; invert: boolean;
                  interpretation: 'silhouette' | 'lines'; minFragmentRatio: number };

  // export
  exportState: { status: 'idle' | 'rendering' | 'error'; progress: number };
  // actions…
}
```
`t` is **not** stored (see §2).

### 7.2 UI Requirements
* **Canvas-first:** the canvas covers 100% of the viewport.
* **Start state:** a preset (the treble clef) auto-plays immediately in `complex` mode. A subtle hint at the bottom (*"Paste an
  image (Ctrl+V), drop an SVG/PNG, or press D to draw"*) disappears after the first interaction.
* **InputModeBar:** `View` | `Draw` | `Upload` | `Presets`.
* **Floating, collapsible glass control panel** (right side):
  * mode toggle `Dual X/Y` / `Complex 1D`
  * **logarithmic** *N* slider (1…1022) plus a numeric input, and the readout `N = 150 / 1022`
  * speed slider, Play/Pause, Reset
  * toggles: Show circles, Show original (ghost), Follow pen
  * raster section (only for raster sources): threshold, invert, Silhouette/Lines, min fragment size
  * **Spectrum chart**: amplitude bars (log scale) by frequency, with the *N* selected terms highlighted
    (dual: X and Y overlaid)
  * **Formula** (toggles the Formula window), **Share link** (copies the URL) and **Export loop (MP4)** with
    progress and cancel
* **Formula window** (floating, non-modal, left side): the full series for the current shape, mode and *N*,
  one term per row, largest first, updated live (deferred) while *N* changes. **Copy for Desmos** and
  **Copy LaTeX** (§4.8). Hidden in draw mode.
* **Keyboard shortcuts:** `Space` play/pause, `R` reset, `D` draw mode, `V` view mode, `←/→` N ∓/± one log
  step, `M` toggle mode, `E` Formula window, `Enter` animate a drawing, `Ctrl+Z` undo stroke, `Esc` cancel
  drawing or close the Formula window.

### 7.3 Share Links (`shareCodec.ts`)
* State lives in the URL hash: `#v=1&mode=complex&n=150&p=<presetId>` or `&d=<encodedPath>`.
* `encodedPath` encodes the **`SampledPath`**, not the source. That works the same for drawings, SVGs and raster
  images, and the image itself is never shared. Points are quantized to a 12-bit grid, delta-encoded with
  zig-zag varints, and the pen mask is run-length encoded. The bytes are compressed with
  `CompressionStream('deflate-raw')` and written as base64url. Target size is ≤ 3 KB.
* On load, a valid hash takes precedence over the auto-play preset. An invalid hash falls back silently.

---

## 8. Video Export (`src/export/videoExporter.ts`)
* **Offline, frame-by-frame** rendering on a dedicated `OffscreenCanvas`, **1920×1080 at 60 FPS**, with a fixed
  fit-to-scene camera (independent of the user's zoom/pan) and the same draw functions as the live view.
* Duration: one loop starting from an empty trail (`LOOP_SECONDS / speed`), plus a 1 s hold on the finished shape.
* Encoding: WebCodecs `VideoEncoder`. Prefer H.264 → **MP4** (uploadable to social platforms). Fall back to
  VP9 → WebM if no H.264 encoder is available. Muxing is done with `mediabunny`.
* Faster than real time and deterministic, so slow hardware can't drop frames. The UI shows progress and a Cancel
  button. If WebCodecs is unavailable, the button is disabled with an explanatory tooltip.

---

## 9. Presets (`src/presets/defaultPaths.ts`)
Every preset must have a clean license, recorded in `README.md → Credits`.
1. **Poland:** the national outline from **Natural Earth** (public domain), simplified and stored as a point list.
2. **Treble clef:** glyph U+E050 from the **Bravura** SMuFL font (SIL Open Font License 1.1), or a hand-authored
   path. Stored as SVG path data.
3. **Signature:** the author's signature, drawn in the app and exported with a dev-only *Copy as preset* action.
   Until it is recorded, a placeholder (π symbol) fills this slot.

---

## 10. Testing & Delivery

### 10.1 Unit Tests (Vitest)
* `fft`: FFT matches the naive DFT; IFFT(FFT(x)) = x.
* `spectrum` / `reconstruct`: a circle reconstructs from one term; a square and a random closed polyline reconstruct
  within tolerance at full *N*, in **both modes**, including at non-sample values of `t`.
* `resample`: uniform spacing, mean is (0, 0), max extent is 1, and the pen mask is preserved.
* `pathJoin`: ordering, reversal/rotation, and travel segments marked pen-up.
* `shareCodec`: round trip within quantization error, and size ≤ 3 KB for M = 1024.
* `formula`: the shown series equals the drawn pen (y mirrored) in both modes. The Desmos string, parsed back,
  draws the same curve in explicit and list form. Also covers number/argument formatting and LaTeX structure.
* `mooreTracer` and `skeleton` on synthetic bitmaps (square, ring with a hole, two blobs, the letter "L", a cross).

UI is verified manually in the browser.

### 10.2 Repository & CI
* Local git repository, one commit per phase. The author creates the GitHub repository and pushes.
* GitHub Actions on push to `main`: `pnpm install` → typecheck → test → build → deploy to GitHub Pages.
  Vite `base = '/fourier-draw/'` for production builds only (`VITE_BASE` overrides it, e.g. `/` for a custom
  domain); the dev server serves from `/`.

---

## 11. Implementation Roadmap
All three phases are delivered in one run after this SDD is approved. The app builds and its tests pass after
each phase, and each phase is a separate commit.

1. **Phase 1 — Core engine & freehand MVP**
   Scaffold (Vite, React, TS, Tailwind, shadcn/ui, Zustand, Vitest). Domain: `types`, `constants`, `fft`,
   `spectrum`, `reconstruct`, `pathJoin`, `resample`, `smoothing`, with tests. Renderer: `CanvasEngine`,
   `camera` (fit only), `layout`, `drawEpicycles`, `drawTrail` (derived trail, comet, ghost). UI: `CanvasViewport`
   with View/Draw modes and multi-stroke drawing, `ControlPanel` (mode, log N slider, speed, play/pause/reset,
   toggles), keyboard shortcuts.
2. **Phase 2 — SVG & raster pipelines**
   `svgParser` + `subpaths`. Raster: `imageDecode`, `grayscale` (Otsu), `binarize`, `mooreTracer`, `skeleton`,
   `rasterPipeline`. Paste, drag & drop and upload. Live raster parameters (debounced). Tests.
3. **Phase 3 — Portfolio polish**
   Presets and auto-play start state with hint. Pan/zoom and follow pen. `drawOverlay` (N + formula).
   `SpectrumChart`. Share links. `videoExporter` (WebCodecs + mediabunny). GitHub Actions Pages workflow. README
   with credits.

---

## 12. Decision Log (design review, 2026-12-08)

| # | Topic | Decision | Replaces (v1) |
|---|-------|----------|---------------|
| 1 | Open/multi-part shapes | Pen-up model: fragments joined by hidden travel segments, `penDown` mask | Implicit single closed loop |
| 2 | Dual X/Y math | One-sided spectrum k = 1..M/2−1, amp ×2, both chains use cos, Y chain rotated π/2 | Full spectrum + `sin` for Y |
| 3 | Platform | Desktop-first; mobile must not break | Unspecified |
| 4 | Meaning of N | Total circles on screen; dual splits ⌈N/2⌉ / ⌊N/2⌋ | Slice per chain |
| 5 | Time | Real-time clock, 12 s per loop at speed 1 | Δt = 2π/M · speed per frame |
| 6 | Trail | Derived from (spectrum, N, t) via masked IFFT; stays after the loop; comet head | Accumulated buffer cleared each loop |
| 7 | M and N slider | M = 1024 fixed; logarithmic N slider + numeric input | M = 512 configurable, linear slider |
| 8 | Raster | Otsu-seeded threshold; Silhouette (Moore, all contours) or Lines (Zhang-Suen); no edge detection in v1 | Threshold or Sobel; Moore + greedy NN |
| 9 | Interaction | Explicit View / Draw modes | Unspecified |
| 10 | Freehand | Multiple strokes, committed by Animate/Enter; undo and cancel | Single stroke |
| 11 | Export | WebCodecs offline render 1080p60 → MP4 (WebM fallback) via mediabunny | Real-time MediaRecorder WebM of visible canvas |
| 12 | Start state | Auto-play a preset + fading hint | Empty canvas + hint |
| 13 | Presets | Poland (Natural Earth), treble clef (Bravura/own), author's signature | Poland, treble clef, unspecified third |
| 14 | Extras | Ghost of original, keyboard shortcuts, share links, spectrum chart | — |
| 15 | Hosting | GitHub Pages via GitHub Actions | — |
| 16 | Tests | Vitest for domain + processing | Tests for `dft.ts` only |
| 17 | Centering | Mean of resampled points (DC = 0), Nyquist bin dropped → N ≤ M − 2 | Bounding-box center |
| 18 | Transform | Radix-2 FFT, naive DFT as test oracle | Naive DFT |
| 19 | Formula | Floating Formula window with the full live series, leading numeric terms on the canvas (and in exports), copy for Desmos and as LaTeX | Generic Σ formula only |

### Assumptions (reviewer's defaults, change on request)
* `LOOP_SECONDS = 12`, `TRAIL_RESOLUTION = 4·M`, comet length ≈ 8% of the loop, min fragment size 0.1% of the image.
* pnpm as the package manager. Node 22 is available locally.
* Processing runs on the main thread (debounced) unless profiling says otherwise.

## 13. Verification Criteria
* Pasting a black-and-white silhouette PNG renders a recognizable animation within **1 s**.
* Dragging the *N* slider redraws the whole trail on every frame at ≥ 55 FPS, with no stale segments.
* Switching `Dual X/Y` ↔ `Complex` is instant on the same input and keeps *N* and `t`.
* A multi-stroke drawing (e.g. a word with a dotted "i") shows no visible travel lines.
* Exporting produces a valid, playable MP4 (or WebM) of exactly one loop at 1920×1080, 60 FPS.
* A share link opened in a fresh tab reproduces the same shape, mode and *N*.
* `pnpm test` and `pnpm build` pass, and the GitHub Pages deployment serves the app under `/fourier-draw/`.
