# QR Shape Studio

A local web application for generating customizable QR codes. Built with React, TypeScript, and Vite.

## Features

- Six variants: Classic shape-based QR, Fluid connected modules with unified eyes, Pixel Art (QArt image-matched modules), Photo Halftone (3×3 subcell photo texture), Doodle hand-drawn marker pages, and Icons flat-colour icon grids.
- Poster frame wrapper available after any QR is generated: wrap the current QR in Stack, Wide or Circle poster layouts with headline, subtitle, CTA, background and accent colours.
- Custom colour pickers everywhere, plus solid, linear and radial foreground gradients for Classic and Fluid QR codes.
- Classic logo insertion with configurable sizing, clear space and plate handling.
- Doodle and Icons pages are searched in Web Workers and verified with jsQR in every preset ink before they are offered; Icons also exposes a custom flat-fill colour picker.
- Scan gate with jsQR verifies every rendered output on white (including transparent backgrounds), with contrast, quiet-zone and logo error-correction warnings.
- Export to SVG and PNG formats, including non-square poster layouts.
- Adjustable error correction levels (L, M, Q, H) for Classic and Fluid.

Doodle and Icons variants are adapted from [Doodle QR](https://qr.arman.wtf/) by [@codingwitharman](https://x.com/codingwitharman).

## Prerequisites

- Node.js 20.19+, 22.12+ or 24+ (`.nvmrc` pins 20, matching the Docker build)

## Setup

1. Install dependencies:
   ```sh
   npm install
   ```

2. Start the development server:
   ```sh
   npm run dev
   ```
   The application will be available at `http://127.0.0.1:5173/`.

## Build and testing

To build the application for production:
```sh
npm run build
```

To run the test suite:
```sh
npm run test
```

## Offline support

The production build is an installable app. A service worker precaches the app shell (page, scripts including the drawing worker, styles, font, manifest and icons), so it reloads offline after one successful visit. It never stores uploads, QR contents, `blob:` or `data:` URLs, or other origins. The development server does not register it.

- **Cache version:** the build writes `dist/sw.js` from `src/sw/sw.js`, naming the cache `qr-studio-<hash>` from the contents of every precached file and the worker template. Any change to them yields a new version; there is no number to bump.
- **Updates:** deploy a new build. Browsers re-check `sw.js` on navigation (nginx serves it with `no-cache`), and the new version takes over once all tabs of the app are closed. To force it during development, use DevTools → Application → Service Workers → "Update" and "skipWaiting".
- **Removing the worker:** replace the deployed `sw.js` with one that unregisters itself, and keep serving it until clients have picked it up:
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

The heading font, Plus Jakarta Sans, is self-hosted under the SIL Open Font License 1.1 (`public/fonts/OFL.txt`).

## License

This project is licensed under the [MIT License](LICENSE).
