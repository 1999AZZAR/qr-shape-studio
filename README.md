# QR Shape Studio

Design custom and artistic QR codes in your browser, with a built-in scan check before export.

**Live:** https://qr.glassgallery.my.id/

QR Shape Studio turns a link or text into a styled QR code, verifies it with a local decoder, and exports **SVG** or **PNG**. Everything — generation, image processing, scanning and export — runs in your browser; no account or server is required.

## Features

### Eight styles
- **Classic** — square, rounded, circle, diamond or custom dot shapes; independent eye shapes; gradients and a centre logo.
- **Fluid** — connected, neighbour-aware modules with unified corner eyes.
- **Pixel Art** — solves your image into the QR modules themselves (QArt-style).
- **Photo Halftone** — a 3×3 subcell photo texture around the data bits.
- **Doodle** — two mechanisms: a hand-drawn marker page with doodles and a short message, or **Lettering** with editable top/middle/bottom-right phrases, optional underlines and small line doodles.
- **Icons** — a grid of flat-colour icons with tweakable ink and fill colours.
- **Blocks** — colour-codes every Reed-Solomon data block across the symbol. **Weave** draws pastel byte trails behind rounded data tiles with diamond repair markers for error correction; **Tiles** keeps the flat block map. Four curated palettes, editable ink/paper, margin and error-correction controls.
- **Topography** — a contour-map sheet where elevation contours, grid, ticks, scale bars and compass are solved around the QR modules; editable ink and paper colours plus a deterministic Shuffle terrain.

### Existing QR input
- **Read an existing QR code** — upload, drop or paste a QR image (PNG, JPG, WebP, GIF or SVG), or scan one with the camera where the browser allows it. The decoded payload fills **Content** exactly, including multiline **vCard**, **Wi-Fi** (`WIFI:`), mailto, tel, SMS, geo, OTP and link payloads, then every style, transform and export applies to the imported content. Decoding and camera frames stay in the browser.

### Customization
- **Transform** — gently rotate (-15° to 15°), skew or scale any generated code inside a padded canvas; the scan gate validates the transformed result before export.
- **Inverted colours** — the "Inverted ink" preset swaps to light modules on a dark surface; the scan gate attempts both normal and inverted decoding and warns that some scanner apps may not read inverted codes.
- **Error correction and margins** — adjustable for Classic, Fluid and Blocks; Blocks exposes how many Reed-Solomon data blocks and error-correction codewords the symbol uses.

### Poster frame
After any QR is generated, wrap it in a **Stack**, **Wide** or **Circle** poster with headline, subtitle, call-to-action, background and accent colours. Poster copy is fitted deterministically, and the composed poster is scan-checked before export.

### Scan check and safety
- **Scan gate** — jsQR checks each output at several sizes and degradations, composited on white for transparent backgrounds.
- **Warnings** — low contrast, quiet zone below 4 modules, logo/error-correction mismatch, and poster fit issues are surfaced beside the affected controls.
- **Active-snapshot export** — a download always matches the content and settings shown on screen; stale artwork cannot be downloaded during debounce, regeneration or image replacement.
- **Encoder cache** — visual-only changes reuse the encoded matrix instead of re-encoding the payload.

### Design and accessibility
- Real thumbnails in the style picker, grouped settings, a sticky proof stage and a calm paper/ink design system.
- Contextual **?** help popovers using native `popover="auto"`, with keyboard Escape/outside dismissal and visible positioning.
- Keyboard-reachable uploads, 44 px touch targets, visible focus rings, live-region announcements, forced-colour support, zoom/reflow at 200–400%, and a skip link.

### Export and offline
- **SVG** (vector, print-friendly) and **PNG** (fixed size) exports with dynamic filenames and visible feedback.
- **PWA** — installable app with an offline app-shell precache, self-hosted Plus Jakarta Sans (SIL OFL) and generated maskable icons.
- **Local-first** — uploads and QR payloads never leave the browser or enter the service-worker cache.

## Tech stack

React 19 · TypeScript · Vite 6 · Vitest 4 · `qrcode` (encoding) · `jsqr` (scan check) · `@resvg/resvg-js` (Node scannability tests) · plain CSS design tokens.

## Prerequisites

- Node.js **20.19+**, **22.12+** or **24+** (`.nvmrc` pins Node 20, matching the Docker build).

## Setup

```sh
npm install
npm run dev
```

The development server listens on http://127.0.0.1:5173/.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and build the production bundle (`dist/`, including generated `qr-worker.js`) |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run unit, renderer, export, PWA plugin and scannability tests |

## Testing and verification

```sh
npm test          # Vitest: 291 tests across renderer, cache, export, PWA, doodle and topography scannability
npm run build     # tsc + Vite production build
npm audit         # expect 0 vulnerabilities
```

### Scannability regression suite

`src/core/qr/scannability.test.ts`, `src/core/topography/topography.test.ts` and `src/core/doodle/doodle.test.ts` rasterise real rendered SVGs with `@resvg/resvg-js` and decode them with `jsqr`. They cover dot/eye shape combinations, error-correction levels, margins, export sizes, backgrounds, Fluid styles, logo plate cases, posters, Topography terrain seeds and the Doodle Lettering mechanism. Tests need no network or browser.

### Browser accessibility checks

`e2e/a11y.mjs` drives the built app with an existing `playwright-core` install and Chromium. It covers help popovers, keyboard/focus behaviour, zoom/reflow, forced colours, responsive layouts, stale-download regression, poster bounds and the dock.

```sh
PLAYWRIGHT_CORE=/path/to/playwright-core \
CHROME_PATH=/path/to/chrome \
BASE_URL=http://127.0.0.1:4173/ \
node e2e/a11y.mjs
```

### Continuous integration

`.github/workflows/ci.yml` runs `npm ci`, `npm test`, `npm run build`, `npm audit` and a Docker build on pushes and pull requests.

## Production and deployment

```sh
docker build -t qr-shape-studio .
docker run -d --name qr-shape-studio -p 127.0.0.1:5054:80 qr-shape-studio
```

- `nginx.conf` serves the hashed assets immutably, returns real 404s for unknown paths (with a custom `404.html`), redirects `/index.html` to `/`, and serves `qr-worker.js` with `no-cache`.
- `index.html` carries SEO metadata, Open Graph/Twitter tags, JSON-LD (`WebSite` + `WebApplication`) and a crawlable static "about" section below the app.
- The hosting environment (shared Caddy + Cloudflare) adds HTTPS, compression and cache in front of the container. After deploying new static images, purge the old URLs in Cloudflare if needed.

### Offline support

The production build registers a service worker that precaches the app shell (page, scripts including the doodle worker, styles, font, manifest and icons), so it reloads offline after one successful visit. It never stores uploads, QR contents, `blob:` or `data:` URLs, or cross-origin requests. The development server does not register it.

- **Cache version:** the build writes `dist/qr-worker.js` from `src/sw/sw.js`, naming the cache `qr-studio-<hash>` from the contents of every precached file and the worker template. Any change to them yields a new version; there is no number to bump.
- **Updates:** deploy a new build. Browsers re-check `qr-worker.js` on navigation (nginx serves it with `no-cache`), and the new version takes over once all tabs of the app are closed. To force it during development, use DevTools → Application → Service Workers → "Update" and "skipWaiting".
- **Removing the worker:** replace the deployed `qr-worker.js` with one that unregisters itself, and keep serving it until clients have picked it up:

  ```js
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((names) => Promise.all(names.filter((name) => name.startsWith("qr-studio-")).map((name) => caches.delete(name))))
        .then(() => self.registration.unregister()),
    );
  });
  ```

  Also remove the registration in `src/main.tsx`.

## Privacy

QR payloads, logos, uploaded images and generated codes are processed locally in the browser and are never sent to this project's server. The hosted deployment uses Cloudflare Web Analytics for aggregate visit counts; see the footer note in the app.

## Browser support

Modern browsers with ES2022, Canvas 2D and the Popover API (Chrome/Edge 114+, Safari 17+, Firefox 125+). Older browsers keep functional help panels via a fallback without native popovers. The in-app scan check is a software test, **not a guarantee** — test printed codes with real phones before production printing.

## Project structure

```
src/
  App.tsx              application shell, state and export flow
  app/                 presets and scan-advice helpers
  assets/              self-hosted font and style thumbnails
  components/          reusable fields, help popovers, sections, upload row
  core/
    doodle/            Doodle + Icons engines and Web Worker search
    export/            failure-safe SVG → PNG export helper
    halftone/          photo halftone renderer
    poster/            poster layout, text fitting and composed scan bounds
    qart/              Pixel Art module solver / renderer
    qr/                encoder cache, validators, Classic/Fluid SVG renderers, paths
    scan/              jsQR scan gate and contrast helpers
  help/                help copy and popover positioning
  hooks/               scan gate, announcements, numeric input helpers
  sw/                  service-worker template and Vite build plugin
  test/                Node SVG rasterisation/decode test helper
e2e/a11y.mjs           browser accessibility and flow checks
docs/                  research, audits, implementation analysis and docs index
public/                manifest, icons, OG image, fonts licence, 404 page
```

See [`docs/README.md`](docs/README.md) for the research, audit and decision records.

## Credits and licence

- MIT License — see [LICENSE](LICENSE).
- Doodle and Icons styles are adapted from [Doodle QR](https://qr.arman.wtf/) by [@codingwitharman](https://x.com/codingwitharman), published under the MIT License at [iarmankhan/doodle-qr](https://github.com/iarmankhan/doodle-qr).
- Topography and the Lettering doodle mechanism are original clean-room implementations; the public demos at [QR doodler](https://qrdoodle.juckul.com/) were studied for behaviour and inspiration, and no code was copied from that site.
- The Blocks error-correction visualisation, Transform controls and inverted-colour guidance are inspired by Lyra's 40C3 talk [“You're telling me a QR coded this”](https://media.ccc.de/v/40c3-2813-youre-telling-me-a-qr-coded-this).
- Plus Jakarta Sans is self-hosted under the SIL Open Font License 1.1 (`public/fonts/OFL.txt`).
- QR Code is a registered trademark of DENSO WAVE INCORPORATED.
