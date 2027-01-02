# Documentation index

Design, research and audit records for QR Shape Studio.

## Audits and research

| Document | What it covers |
| --- | --- |
| [`creative-qr-research.md`](creative-qr-research.md) | Survey of creative QR styles, papers and libraries; rationale for Doodle, Icons, Pixel Art, Halftone, gradient and poster options. |
| [`ui-ux-audit.md`](ui-ux-audit.md) | First UI/UX audit (keyboard uploads, layout, poster copy, size validation, focus and error UX). |
| [`help-a11y-analysis.md`](help-a11y-analysis.md) | Contextual help popover spec, help copy inventory and accessibility gaps (status announcements, forced colours, headings, focus restoration). |
| [`ui-ux-audit-v2-claude.md`](ui-ux-audit-v2-claude.md) | Second-round visual/UX critique from Claude: proof-sheet art direction, design tokens, mobile dock, component specs. |
| [`ui-ux-audit-v2-codex.md`](ui-ux-audit-v2-codex.md) | Independent second-round audit from Codex: stale-export and poster-clipping reproductions, typography/colour tokens, smoothness contract. |
| [`ui-ux-v2-codex-review.md`](ui-ux-v2-codex-review.md) | Post-implementation review of the proof-sheet redesign (if present). |
| [`seo-audit.md`](seo-audit.md) | Technical SEO audit: metadata, social cards, 404s, structured data, crawlable content, CLS and cache headers. |
| [`issues-prs-analysis.md`](issues-prs-analysis.md) | Analysis and resolution plan for GitHub issues #7–#12 and Dependabot PRs #2/#4/#5/#6. |

## Product notes

| Document | Purpose |
| --- | --- |
| [`../README.md`](../README.md) | User/developer overview: features, setup, testing, PWA, deployment, privacy. |
| [`TODO.md`](TODO.md) | Remaining ideas and follow-up work. |

## Architecture summary

- **Rendering** — Classic/Fluid encode via a bounded matrix cache (`src/core/qr/encoder.ts`); Doodle (marker page and hand-lettered mechanism) and Icons search in Web Workers; Pixel Art solves modules with the QArt solver; Photo Halftone builds a 3×3 subcell grid; Blocks maps QR modules to interleaved Reed-Solomon data/error-correction blocks; Topography solves a contour height field around an error-correction-H matrix and renders a map sheet; Transform wraps any SVG in a padded rotated/skewed canvas; Poster wraps any generated SVG with fitted text.
- **Verification** — `src/core/scan/check.ts` rasters SVG outputs and decodes them with jsQR at multiple scales; `src/core/qr/scannability.test.ts` provides deterministic Node regression coverage with resvg.
- **State/safety** — the active output carries an immutable source snapshot; export handlers verify freshness synchronously before downloading.
- **Offline** — `src/sw/plugin.ts` emits a content-hashed app-shell precache into `dist/qr-worker.js`; `src/main.tsx` registers it in production only.
- **Help/accessibility** — `src/components/HelpTip.tsx` uses native popovers; `src/help/content.ts` holds copy; `e2e/a11y.mjs` drives Chromium checks.
