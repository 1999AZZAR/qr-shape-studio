# Roadmap & TODOs

Completed in the current build: finder/eye shapes, input debouncing, logo plate toggle and overlap cleanup, gradients, distinct eye colours, solid/linear/radial fill, custom colour pickers and hex input, all styles, including Doodle lettering and Topography, poster frame, scan gate, accessible help popovers, PWA/offline shell, SEO metadata/404/CLS, export safety, encoder cache, scannability tests and CI.

## Future enhancements

- [ ] **Bundle splitting** — lazy-load Doodle/Icons/QArt/Halftone/Poster modules and jsQR to reduce the initial JS bundle below the 500 kB warning threshold; handle `vite:preloadError` after redeploys.
- [ ] **Node 22 / Vite 7 / Vitest 5** follow-up (Node 20 EOL was 2026-04-30); update Docker, CI and `.nvmrc` together.
- [ ] **More export formats** — WebP/JPEG/PDF (vector poster PDF), copy-to-clipboard PNG.
- [ ] **Direct phone testing** — real-device scan verification workflow; screen-reader checks with NVDA/VoiceOver/TalkBack; Safari/Firefox verification.
- [ ] **Doodle candidate preview** — show the best candidate while searching and pre-warm the worker on Doodle/Icons hover/focus; measure on low-end hardware.
- [ ] **Additional guides** — print-size, logo safety and halftone guides with working examples; Indonesian interface/localisation with reciprocal `hreflang`.
- [ ] **Hosting follow-ups** — HSTS in shared-caddy for this host; accurate sitemap `lastmod` in the hub Worker; Search Console setup and GlassGallery projects link.
- [x] **Doodle QR licence** — upstream [iarmankhan/doodle-qr](https://github.com/iarmankhan/doodle-qr) is MIT licensed; credits updated.
