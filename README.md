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

- Node.js 18 or later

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

## License

This project is licensed under the [MIT License](LICENSE).
