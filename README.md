# FourierDraw

Turn any shape into a Fourier epicycle animation, entirely in the browser. You can paste an image, drop an SVG,
or draw with the mouse.

- **Two visualizations.** *Complex 1D*: one chain of rotating circles draws the shape. *Dual X/Y*: two chains
  project the x and y coordinates onto the pen.
- **Real-time exploration.** Change the number of epicycles *N* (logarithmic slider), the speed, and pan/zoom.
  Changing *N* redraws the whole trail instantly.
- **Any input.** Freehand drawing with several strokes, SVG files (every shape element, transforms, subpaths), and
  PNG/JPG images. For images you choose between *Silhouette* (outlines, including holes) and *Lines* (stroke
  centerlines, good for sketches and signatures). Separate parts are joined with hidden pen-up moves.
- **The formula behind it.** The canvas shows the first terms of the series with real coefficients. The
  *Formula* window (`E`) lists every term for the current *N*, live, and copies the curve for Desmos or as LaTeX.
- **Share and export.** Share a link that encodes the shape, mode and *N* in the URL. Export one loop as a
  1080p60 MP4, rendered frame by frame with WebCodecs.
- **No backend.** Images never leave your device.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `R` | Restart the loop |
| `F` / double-click | Fit view |
| `D` / `V` | Draw mode / view mode |
| `M` | Toggle Complex 1D ↔ Dual X/Y |
| `E` | Formula window (`Esc` closes it) |
| `←` / `→` | Decrease / increase N |
| `Enter`, `Ctrl+Z`, `Esc` | Animate, undo stroke, cancel (draw mode) |
| `Ctrl+V` | Paste an image or SVG markup |

## Development

Requires Node 22+ and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # Vitest unit tests (domain + processing)
pnpm build        # type-check + production build (base path /fourier-draw/)
```

Set `VITE_BASE=/` when building for a custom domain.

The design is described in [docs/SDD.md](docs/SDD.md). Pure math lives in `src/domain/`, input pipelines in
`src/processing/`, the Canvas engine in `src/renderer/`, video export in `src/export/`, and React UI in
`src/components/`.

### Regenerating presets

```sh
pnpm presets:poland <path>/ne_50m_admin_0_countries.geojson
pnpm presets:clef <path>/Bravura.otf
```

To record your own signature preset, draw it in dev mode, press **Copy as preset**, and paste the result into
`src/presets/data/signature.ts`. Then point the `signature` entry in `src/presets/defaultPaths.ts` to it.

## Deployment

`.github/workflows/deploy.yml` type-checks, tests and builds every push and pull request, and deploys `main` to
GitHub Pages. In the repository settings, set **Pages → Source** to **GitHub Actions**.

## Credits

- **Poland outline:** [Natural Earth](https://www.naturalearthdata.com/), 1:50m Admin 0 Countries (public domain).
- **Treble clef:** glyph U+E050 from [Bravura](https://github.com/steinbergmedia/bravura),
  © 2015 Steinberg Media Technologies GmbH, licensed under the
  [SIL Open Font License 1.1](https://openfontlicense.org/). Bravura is a Reserved Font Name.
- **Video muxing:** [Mediabunny](https://mediabunny.dev) (MPL-2.0).
