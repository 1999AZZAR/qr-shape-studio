# QR Shape Studio: open issues and PRs (analysis, 2027-01-02)

Base: `master` @ `335e338`. Repository: 1999AZZAR/qr-shape-studio.

## 1. Summary

| Item | Status on master | Action |
|---|---|---|
| #7 PNG export | Partial | Finish helper, add tests |
| #8 Vulnerabilities | Open, worse than filed (8, was 7) | Do first (matrix A) |
| #9 Zoom and a11y | Code done; verification left | 200% zoom check and a clean full e2e run, then close |
| #10 Re-encoding | Open | Small cache in the encoder |
| #11 PWA | Manifest and most icons done; font, service worker, 192 maskable missing | Implement |
| #12 Tests and CI | Open (no `.github/` directory) | Implement after #8 |
| PRs #2, #4, #5, #6 | None reaches audit 0 | Supersede with one commit, close |

Order: **#8, then #12, #7, #10, #11**. #9 can be closed at any point after its zoom check.

## 2. What was verified, and what was not

Run on current master and current dependencies (host Node 24.24.0, npm 12.0.1):

- `vitest run`: 6 files, 67 tests passed.
- `tsc --noEmit`: passed. `vite build` (output in a scratch directory): passed; main chunk 512.70 kB (size warning), worker 80.12 kB.
- `e2e/a11y.mjs` with local Chromium: **5216/5217**. The failure was `390 Icons Help: Variant: expanded false`. That open/Escape step then passed 40/40 in isolation, so it was not reproduced; the full suite was not re-run.
- Dependency options: lockfile-only resolution plus `npm audit` in scratch copies.
- Decode trial: 388 generated SVGs, Chromium and `resvg` 0.51.0 (through `nix run`/`nix build`), decoded with `jsqr` 1.4.0.

**Not run:** tests, build, type check or Docker build on any upgraded dependency set; any Docker build; the `@resvg/resvg-js` npm binding itself; real phones, screen readers, iOS Safari.

## 3. Issues

### #7: PNG export failure-safe, remove `unescape`

| Criterion | Status |
|---|---|
| Replace deprecated base64 conversion | Open: `src/App.tsx:156` |
| Handle image load, draw, encode failures | Mostly done (`onerror`, `try/catch`, `src/App.tsx:127-163`); oversized canvas still unhandled |
| Release temporary object URLs | Open for PNG (uses data URLs); SVG path revokes immediately after `click()` |
| Visible export error | Done (`src/App.tsx:997`, `role="status"` at 1213) |
| Tests for success and failure | Open |

Remaining silent failure: `canvas.toDataURL` returns `"data:,"` for a canvas the browser cannot back, without throwing, so the UI would report "PNG downloaded." Stack posters are at least 1.2 times taller than wide, so size 4096 gives 4096×4915 or more (about 20 M pixels). This likely exceeds the iOS Safari canvas area limit (about 16.7 M pixels; not tested here).

Plan:

1. New `src/core/export/png.ts`: `svgToPngBlob(svg, width, height, deps)`, with `deps = { createImage, createCanvas, createObjectURL, revokeObjectURL }` defaulting to the browser APIs.
2. Load the SVG from `URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }))`. This removes `unescape` and base64 entirely.
3. Use `canvas.toBlob`; treat `null` as failure. Also fail on a missing 2D context or a throwing `drawImage`.
4. Revoke the SVG URL in `finally`. Share one `downloadBlob(blob, filename)` for SVG and PNG, revoking on a later tick.
5. `App.tsx`: replace `downloadPng`/`downloadSvg`; keep the existing "Try a smaller size." note.
6. `src/core/export/png.test.ts` (node environment, fake deps, no jsdom): success; image error; null context; `drawImage` throws; `toBlob` returns null; URL revoked on every path; non-Latin-1 text in the SVG.

### #8: Dependency vulnerabilities

Current `npm audit`: 8 packages (3 critical, 1 high, 4 moderate): `vite`, `vitest`, `tinypool` (critical), `source-map-js` (high), `esbuild`, `@vitest/mocker`, `vite-node`, `semver` (moderate). With `--omit=dev`: 3, because `vite` and `@vitejs/plugin-react` are listed under `dependencies`. None of the listed packages is browser runtime code.

Acceptance: all four criteria open. Plan in section 5.

### #9: Pinch zoom and accessibility

| Criterion | Status |
|---|---|
| Remove `maximum-scale` / `user-scalable` | Done (`index.html` viewport is `width=device-width, initial-scale=1.0`) |
| 200% zoom and narrow widths | Narrow widths covered by e2e (320, 390, 768, 1440; no horizontal overflow). 200% zoom not explicitly tested here |
| Keyboard, focus, names, contrast | Keyboard, focus and names covered by e2e, except one unreproduced failure (`aria-expanded` not reset after Escape); contrast 4.52:1 to 16:1 as reported in `docs/ui-ux-audit.md` (not re-measured) |
| No hidden controls or clipped preview | Overflow checks pass; visual check at 200% still to do |

Plan: manual pass at 200% zoom (and 400% for WCAG 1.4.10) through upload, each variant and export. Optionally add one assertion to `e2e/a11y.mjs` that the viewport meta contains neither `maximum-scale` nor `user-scalable`. Close after that pass and a clean full e2e run. NVDA, VoiceOver and TalkBack remain manual items listed in `docs/help-a11y-analysis.md`.

### #10: Do not re-encode on visual changes

All four criteria are open except that current tests and build pass. `qrConfig` (`App.tsx:353`) and `fluidConfig` (`App.tsx:409`) include colours, shapes, margin and size, and each change calls `encodeQRCode` (`core/qr/index.ts:21`, `core/qr/fluid.ts:87`). Halftone also re-encodes on strength, contrast and invert (`core/halftone/index.ts:189`). Doodle and Icons already cache their art; ink, fill and size only re-render.

Plan (one cache covers all three callers, no React changes):

1. In `src/core/qr/encoder.ts`, keep a bounded `Map` (about 4 entries) keyed by `${errorCorrection}\u0000${data}`.
2. Return the cached matrix (checked: classic, fluid and halftone only read it); type it `ReadonlyArray<ReadonlyArray<boolean>>` (renderers only read it). Adjust renderer signatures to match.
3. Do not cache thrown errors (for example, data too long).
4. `src/core/qr/encoder.test.ts`: spy on `QRCode.create`. Same data and ECC with different colour, shape, margin, size, logo and fluid options gives 1 call; changed data or ECC gives 2. Export a reset function, or use unique payloads per test.

A logo upload forces ECC to H (`App.tsx`, `handleLogoUpload`), so a re-encode there is correct when ECC was lower.

### #11: Local-first PWA

| Criterion | Status |
|---|---|
| Self-host font, remove Google Fonts | Open (`index.html:55-57`) |
| 192 and 512 maskable PNG icons | Partial: 192 and 512 "any" plus 512 maskable exist; **192 maskable missing** |
| Versioned app-shell precache | Open |
| Installability and offline reload, no user data cached | Open |
| Document cache-version updates | Open |

Plan in section 7.

### #12: Scannability tests and CI

All four criteria open. Existing tests assert SVG strings only. `e2e/a11y.mjs` checks the in-app scan gate for default shapes but needs a browser and is not a CI gate. Plan in sections 6 and 8.

## 4. Pull requests

Audit results come from each PR head's own lockfile.

| PR | Change | Merge state | Audit after | Verdict |
|---|---|---|---|---|
| #2 | vite ^8.2.2, vitest ^4.1.11 | Conflicting | 5 (1 critical, 1 high, 3 moderate) | Close: conflicts, vite 8 major, still vulnerable |
| #4 | source-map-js 1.2.2 (lockfile only) | Clean | 7 | Safe but superseded; close |
| #5 | vitest ^5.0.5 | Clean | 3 (vite, semver, source-map-js) | Close: vitest 5 needs Node ^22.12 / ^24 / >=26 |
| #6 | vite ^6.4.5, vitest ^5.1.0 | Conflicting | 3 (same) | Close: same Node conflict; vite 6.4.5 is still in the vulnerable range (<6.4.6) |

On node:20, `npm ci` for #5/#6 would warn about unsupported engines and `npm test` would run on an unsupported runtime. The current Dockerfile does not run tests, so a passing Docker build would not reveal this.

## 5. Recommended dependency matrix

All rows resolved to **0 vulnerabilities** in lockfile-only trials (after also updating `semver` and `source-map-js`).

| Option | vite | vitest | plugin-react | Node | Note |
|---|---|---|---|---|---|
| **A (recommended now)** | 6.4.6 | 4.1.12 | 5.2.0 | 20.19+ | No runtime or bundler change |
| B (follow-up) | 7.3.8 | 5.1.2 | 5.2.0 | 22.12+ | Change Docker, CI, `engines` together |
| C (not now) | 8.4.6 | 5.1.2 | 6.4.0 | 22.12+ | Rolldown bundler migration |

Option A also resolves `semver` 6.3.2 and `source-map-js` 1.3.0, and drops the nested vite 5 / esbuild 0.21 and `tinypool`.

```sh
npm install vite@^6.4.6
npm install -D vitest@^4.1.12
npm update semver source-map-js
npm ci && npm audit && npm test && npm run build
docker build -t qr-shape-studio .
```

- Vitest 2 to 4 is two majors. The tests use basic `describe`/`it`/`expect` and there is no Vitest config, so risk looks low, but it is unverified.
- Node 20 reached end of life on 2026-04-30. Schedule option B soon after A.
- Add `"engines": { "node": "^20.19.0 || ^22.12.0 || >=24.0.0" }` and `.nvmrc`; give the same range in the README. README "Node.js 18 or later" is already wrong (`@vitejs/plugin-react` 5.2.0 needs ^20.19 or >=22.12).
- Optional, separate change: move `vite` and `@vitejs/plugin-react` to `devDependencies`.
- Dependabot PRs may close themselves once master is updated; otherwise close with a link to the commit.

## 6. Deterministic scannability tests

**Approach:** generate SVG with the real renderers, rasterize in Node with `@resvg/resvg-js` (dev dependency, ^2.6.2, MPL-2.0, prebuilt binaries, no browser or network), decode RGBA with the existing `jsqr`. Adding it to option A still audits at 0. Set `font: { loadSystemFonts: false }` and a white background.

**Trial results** (same in Chromium and resvg CLI 0.51.0):

- At the requested export size (first Chromium run), `jsqr` failed some default-styled codes at 1024 and 4096, and some payload/shape pairs at 512.
- At **10 px per module** (the base view in `src/core/scan/check.ts`), every non-logo case passed: classic dot × eye × ECC × 3 payloads (240), fluid eye × radius × ECC (36), and margins 0/1/2/4/16 (40 size cases).
- Therefore decode at `(modules + 2 × margin) × 10` px. For export sizes, render at the real size and box-downsample to that width when larger (resvg plus a small averaging function in the test helper). This passed with the resvg CLI and ImageMagick's box filter.
- The failures are logo cases only, with the same 38 cases in both rasterizers (the logo fixtures differed: PNG in Chromium, SVG in resvg). Posters were not part of the trial.
- The 8×8 PNG used in `e2e/a11y.mjs` **fails to decode in resvg**, which silently drops the logo and gives false passes. Use an inline SVG data-URL logo (or a freshly made valid PNG) and assert the logo pixel is present.

**File:** `src/core/qr/scannability.test.ts` plus `src/test/decode.ts` (the helper takes separate width and height, since posters are not square).

| Group | Cases |
|---|---|
| Shapes | 5 dot shapes (custom = the diamond preset) × 4 eye shapes, ECC H, 2 payloads (short, alignment-pattern length) |
| ECC | L, M, Q, H with rounded/square, plus a UTF-8 payload |
| Margin | 0 (minimum allowed), 4, 16. Also state in the test name that 4 is the recommended quiet zone |
| Size | 128, 256, 1024, 4096 |
| Background | coloured and `none` (composited on white) |
| Fluid | 3 eye styles × radius 0, 0.36, 0.5 |
| Logo | off; on at ECC H, ratio 0.2, padding 0.28, plate on and off; ratio 0.32, padding 0, ECC H |
| Poster | one per template around a classic code; decode at width `wrapPoster(...).scanModules × 10` with height in proportion (as `isReadable` does) |

Notes:

- Keep the full cross product small: the table is a few dozen cases, and 4096 px only needs 2 or 3.
- Known limits, not asserted as passing: ECC H with ratio 0.2/padding 0.8 or ratio 0.32/padding 0.28 or 0.8 (plate on) fail. They are reachable with the sliders and the app's scan gate blocks export. Many L/M/Q logo combinations fail too.
- A `jsqr` pass is a regression signal, not proof for every phone, and one view is weaker than the app's five-view gate.
- Exclude Pixel Art, Halftone, Doodle and Icons here: they depend on canvas image loading or time-budgeted search. Renderer-level cases with fixed matrices can be added later.
- `tsc` type-checks tests under `src`, and Docker runs `tsc`, so the helper must type-check. The lockfile must include the musl binaries for node:alpine (verify with the Docker build).
- If a case fails on the npm binding, investigate it; do not remove it to get green.

## 7. PWA and self-hosted font (#11)

**Font.** Only `h1` uses Plus Jakarta Sans (`src/styles.css:127`, weight 800).

- Vendor `src/assets/fonts/plus-jakarta-sans-latin-800.woff2` (from `@fontsource/plus-jakarta-sans` 6.0.2 or the upstream release; no runtime dependency needed) so Vite hashes it into `/assets/`.
- Ship the SIL OFL 1.1 text as `public/fonts/OFL.txt`.
- Add `@font-face` with `font-display: swap`; remove the three Google Fonts links. Add latin-ext only if non-Latin-1 headings appear.

**Icons.** Add `public/icon-maskable-192.png` and its manifest entry.

**Service worker.** Prefer a small custom Vite plugin over `vite-plugin-pwa` (fewer dependencies; audit it first if chosen anyway).

- `src/sw/sw.js` template plus a plugin in `vite.config.ts` that, in `closeBundle`, lists the built files and writes `dist/sw.js`.
- Precache: `/` (**not** `/index.html`, which nginx redirects with 301; a redirected response cannot answer a navigation), hashed JS and CSS **including the doodle worker chunk**, the font, manifest, icons, favicons.
- Fetch precache entries with `new Request(url, { cache: "reload" })`: icons and the manifest are unhashed and served with `max-age=3600`, so the HTTP cache could otherwise fill a new version with old files.
- Cache name `qr-studio-<hash of precached file contents>`. The version changes automatically with content; `activate` deletes only other `qr-studio-*` caches.
- Fetch: same-origin GET only. Navigations to `/`: network first, cached `/` offline (`ignoreSearch`). Precached assets: cache first. Everything else: pass through, never `cache.put` at runtime. Uploads, payloads, `blob:` and `data:` URLs are therefore never cached. Cross-origin requests (Cloudflare Web Analytics) are ignored.
- Unknown paths must still return the real 404; do not add an SPA fallback.
- No `skipWaiting` at first: a new version takes over after all tabs close, which avoids mixed assets.
- Register in `src/main.tsx` only when `import.meta.env.PROD`, after `load`; ignore registration errors.

**nginx.** `/sw.js` currently falls into `location /` (`max-age=3600`). Add:

```nginx
location = /sw.js {
    add_header Cache-Control "no-cache";
    try_files $uri =404;
}
```

**Build.** The Dockerfile copies named paths only. If the plugin or template lives outside `src/`, `public/` or `vite.config.ts`, add a `COPY`.

**Docs.** README: how the cache version is derived, how to force an update, how to remove the worker (ship a self-unregistering `sw.js`).

**Tests.** Node test of the manifest generator (includes `/`, worker, font; excludes `404.html`, `sw.js`, `og-image.png`). Manual or local Playwright: install prompt, offline reload, Doodle offline, no `fonts.googleapis.com` requests, Cache Storage holds only the shell, update after a rebuild.

## 8. CI workflow (`.github/workflows/ci.yml`)

```yaml
name: CI
on:
  push:
    branches: [master]
  pull_request:
permissions:
  contents: read
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - run: npm audit
  docker:
    runs-on: ubuntu-latest
    needs: verify
    steps:
      - uses: actions/checkout@v7
      - run: docker build -t qr-shape-studio:ci .
```

- `.nvmrc` = `20` with option A, matching Docker; move both to 22 with option B.
- Audit is a separate job so a new advisory is not confused with a code failure.
- Tests need no browser, system packages or secrets. Installing needs the npm registry; test execution needs no network.
- Keep `e2e/a11y.mjs` out of the required gate: it needs an external `playwright-core` and Chromium, took several minutes here and had one unreproduced failure.
- Pin actions to commit SHAs if stricter supply-chain control is wanted. Requiring these checks is a branch-protection setting.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Vitest 4 behaviour differences | Run all 67 tests and build before committing |
| resvg npm binding differs from CLI 0.51.0 / browsers | Run the matrix early; keep the browser scan gate |
| Decoder scale sensitivity | Decode at 10 px/module; document why |
| Stale service worker after deploy | Content-hash cache name, `no-cache` on `sw.js`, kill-switch documented |
| Node 20 end of life | Option B follow-up |
| Large posters fail on iOS | `toBlob` null check; consider capping poster pixel area |

## 10. Checklist

- [ ] #8: option A, `engines`, `.nvmrc`, README; `npm audit` 0; tests, build, Docker pass
- [ ] Close PRs #2, #4, #5, #6 as superseded
- [ ] #12: `@resvg/resvg-js`, scannability suite with valid logo fixture, `ci.yml`
- [ ] #7: `src/core/export/png.ts` and tests; `unescape` gone
- [ ] #10: encoder cache and call-count test
- [ ] #11: font and OFL, 192 maskable icon, service worker, nginx rule, README, offline check
- [ ] #9: 200% and 400% zoom pass and a clean full e2e run, then close
- [ ] Follow-up: Node 22 with vite 7 and vitest 5

## References

Queried during this analysis: GitHub issues #7 to #12 and PRs #2, #4, #5, #6; `npm audit` and `npm view` (npm registry).

- GitHub. (n.d.). *Vite: Network-exposed development server permits remote code execution* (GHSA-p4f5-76q4-ffq7). https://github.com/advisories/GHSA-p4f5-76q4-ffq7
- GitHub. (n.d.). *When Vitest UI server is listening, arbitrary file can be read and executed* (GHSA-5xrq-8626-4rwp). https://github.com/advisories/GHSA-5xrq-8626-4rwp
- GitHub. (n.d.). *Tinypool: Prototype pollution gadget in worker options leads to remote code execution* (GHSA-5gmw-xhrv-c9v3). https://github.com/advisories/GHSA-5gmw-xhrv-c9v3
- GitHub. (n.d.). *source-map-js allows event-loop denial of service* (GHSA-68fv-2mgg-jv7q). https://github.com/advisories/GHSA-68fv-2mgg-jv7q
- GitHub. (n.d.). *node-semver has ReDoS in range parsing* (GHSA-rfgr-cjwv-66j6). https://github.com/advisories/GHSA-rfgr-cjwv-66j6

Standard documentation, cited from background knowledge and not fetched in this session (includes the Node 20 end-of-life date, canvas limits and service worker behaviour):

- Mozilla. (n.d.). *HTMLCanvasElement: toDataURL() method*. MDN Web Docs. https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toDataURL
- Mozilla. (n.d.). *Using service workers*. MDN Web Docs. https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers
- Node.js. (n.d.). *Node.js releases*. https://nodejs.org/en/about/previous-releases
- World Wide Web Consortium. (2023). *Web Content Accessibility Guidelines (WCAG) 2.2*. https://www.w3.org/TR/WCAG22/
