export const HELP = {
  content: {
    name: "Content",
    body: "Link or text people get when they scan. Bare domains get https:// added. Shorter content scans better. You can also read an existing QR image, drop or paste one, or scan it with the camera.",
  },
  scan: {
    name: "Scan check",
    body: "We read your design with a test scanner, including small and blurred copies. Download unlocks when it passes. This is not a guarantee: test with a real phone before printing.",
  },
  ecc: {
    name: "Error correction",
    body: "Lets a code still scan when part is covered or damaged. Higher levels allow more damage but make a denser pattern. Keep H if you add a logo.",
  },
  "custom-path": {
    name: "Custom shape",
    body: "Draw one square of the code as an SVG path. ViewBox is four numbers giving its coordinate area, such as 0 0 1 1. Solid shapes that fill most of the area scan best.",
  },
  margin: {
    name: "Margin",
    body: "The empty border around the code, measured in code squares (0 to 16). Use at least 4 so cameras can find it.",
  },
  logo: {
    name: "Centre logo",
    body: "Adds an image in the middle. PNG, JPG, WebP, GIF or SVG, up to 1 MB. Uploading sets error correction to H. Keep it small and recheck the scan status.",
  },
  "pixel-detail": {
    name: "Detail",
    body: "More detail shows more of your picture but makes smaller squares, which are harder to scan from a distance. Start with Medium.",
  },
  "halftone-strength": {
    name: "Photo strength",
    body: "How strongly the photo shows through. If the code would not read, we lower the effect automatically.",
  },
  message: {
    name: "Message on the code",
    body: "Short words drawn on the design, up to 44 characters. This is not what the code opens; Content is. Characters the pen cannot draw are skipped.",
  },
  "blocks-palette": {
    name: "Block palette",
    body: "Each colour is one Reed-Solomon data block; lighter tints and diamonds mark its error-correction codewords. Weave draws each byte as a pastel ribbon behind the tiles; Tiles keeps the flat colour map.",
  },
  transform: {
    name: "Transform",
    body: "Rotates, skews or shrinks the whole design inside a padded canvas. Keep transforms gentle and recheck the scan badge; downloads stay locked until the transformed code passes.",
  },
  "doodle-mechanism": {
    name: "Doodle mechanism",
    body: "Marker page fills the code with a page of small marker sketches and one message. Lettering writes large hand-lettered phrases in the top, middle and bottom-right spaces, then fits the code around them.",
  },
  "lettering-words": {
    name: "Lettering phrases",
    body: "Type up to three phrases. Use a line break to start a new line. Leave a field empty to use the suggested words for your link. These words are decoration; Content is what the code opens.",
  },
  "lettering-look": {
    name: "Lettering details",
    body: "Underlines draw a wobbly line under each phrase. Small doodles fill spare gaps with hearts, stars, flowers and other line drawings.",
  },
  poster: {
    name: "Poster frame",
    body: "Places your code on a printable page with a headline and call to action. Long text is made smaller to fit. The finished poster is scan-checked.",
  },
} as const satisfies Record<string, { name: string; body: string }>;

export type HelpId = keyof typeof HELP;
