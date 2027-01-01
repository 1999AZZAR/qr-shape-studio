export const HELP = {
  variant: {
    name: "Variant",
    body: "Pick the look of your code. Classic and Fluid are the most adjustable. Pixel Art and Halftone use your photo. Doodle and Icons draw artwork. Check the scan status after switching.",
  },
  content: {
    name: "Content",
    body: "The link or text people get when they scan. A bare address like example.com gets https:// added. Shorter content gives bigger squares that are easier to scan.",
  },
  scan: {
    name: "Scan check",
    body: "We read your design with a test scanner, including small and blurred copies. Export unlocks when it passes. This is not a guarantee: test with a real phone before printing.",
  },
  export: {
    name: "Export",
    body: "SVG stays sharp at any size and suits print. PNG is a fixed-size picture for chat and documents. Both unlock only after the scan check passes.",
  },
  "svg-source": {
    name: "SVG source",
    body: "The drawing instructions behind your code, for designers and developers. You do not need this to export.",
  },
  ecc: {
    name: "Error correction",
    body: "Lets a code still scan when part is covered or damaged. Higher levels allow more damage but make a denser pattern. Keep H if you add a logo.",
  },
  "dot-shape": {
    name: "Dot shape",
    body: "The small shapes that hold your data. Circle, Diamond and Custom keep a few alignment squares solid so scanners can find them. Thin or tiny custom shapes can fail the scan check.",
  },
  "custom-path": {
    name: "Custom shape",
    body: "Draw one square of the code as an SVG path. ViewBox is four numbers giving its coordinate area, such as 0 0 1 1. Solid shapes that fill most of the area scan best.",
  },
  "eye-shape": {
    name: "Eye shape",
    body: "The three large corner markers a camera uses to find your code. Square is the most reliable. Diamond has cut corners so it still scans. Check the scan status after changing it.",
  },
  "fluid-eye": {
    name: "Eye style",
    body: "Style of the three corner markers that cameras look for. Keep them clear and dark against the background.",
  },
  "fluid-radius": {
    name: "Corner roundness",
    body: "How round the connected shapes look. Check the scan status after large changes.",
  },
  foreground: {
    name: "Foreground",
    body: "Colour of the code itself. Use a dark colour on a light background, with contrast of at least 4.5:1.",
  },
  "eyes-match": {
    name: "Eyes match foreground",
    body: "Keeps the corner markers the same colour as the code. Turn off to choose another. Keep it just as dark.",
  },
  "fill-style": {
    name: "Fill style",
    body: "Solid uses one colour. Linear and Radial blend two colours. Both colours must be dark enough against the background.",
  },
  "gradient-end": {
    name: "Gradient to",
    body: "The second colour of the blend. Pale end colours are a common reason for scan failure.",
  },
  "gradient-angle": {
    name: "Gradient angle",
    body: "Direction of the blend in degrees, 0 to 360. It changes the look only; the two colours matter most for scanning.",
  },
  size: {
    name: "Size",
    body: "Width of the exported image in pixels, 128 to 4096. Use 1024 for screens and 2048 or SVG for print.",
  },
  margin: {
    name: "Margin",
    body: "The empty border around the code, measured in code squares (0 to 16). Use at least 4 so cameras can find it.",
  },
  "background-mode": {
    name: "Export background",
    body: "Transparent lets the surface behind show through. Place it only on light, plain surfaces: we test it on white.",
  },
  background: {
    name: "Background",
    body: "Colour behind the code. Light, plain colours scan best.",
  },
  logo: {
    name: "Centre logo",
    body: "Adds an image in the middle. PNG, JPG, WebP, GIF or SVG, up to 1 MB. Uploading sets error correction to H. Keep it small and recheck the scan status.",
  },
  "logo-size": {
    name: "Logo size",
    body: "How much of the code the logo covers. Smaller is safer.",
  },
  "logo-space": {
    name: "Clear space",
    body: "Empty padding around the logo. It separates the logo from the code but also hides more of it.",
  },
  "logo-plate": {
    name: "Show plate",
    body: "A solid patch behind the logo so it stands out. Pick a colour that contrasts with your logo.",
  },
  "source-image": {
    name: "Source image",
    body: "Your photo becomes part of the code. PNG, JPG, WebP or GIF, up to 4 MB. Simple, high-contrast subjects work best. The file is processed in your browser.",
  },
  "pixel-detail": {
    name: "Detail",
    body: "More detail shows more of your picture but makes smaller squares, which are harder to scan from a distance. Start with Medium.",
  },
  "halftone-strength": {
    name: "Photo strength",
    body: "How strongly the photo shows through. If the code would not read, we lower the effect automatically.",
  },
  "image-contrast": {
    name: "Image contrast",
    body: "Separates light and dark parts of your photo before it is turned into squares. Raise it if the picture looks flat.",
  },
  "image-invert": {
    name: "Invert image",
    body: "Swaps the light and dark parts of the photo. It does not swap your code colours.",
  },
  message: {
    name: "Message on the code",
    body: "Short words drawn on the design, up to 44 characters. This is not what the code opens; Content is. Characters the pen cannot draw are skipped.",
  },
  ink: {
    name: "Ink",
    body: "Colour of the drawing and the code. Choose a dark ink: it is drawn on white.",
  },
  "icon-fill": {
    name: "Icon fill",
    body: "Flat colour inside the icons. Keep it much lighter than the ink so the code stays readable.",
  },
  shuffle: {
    name: "Shuffle",
    body: "Draws a new layout. It can take several seconds; Cancel stops it. Your content and colours stay the same.",
  },
  poster: {
    name: "Poster frame",
    body: "Places your code in a printable frame with a headline and call to action. The finished poster is scan-checked.",
  },
  "poster-template": {
    name: "Poster template",
    body: "Stack is tall, Wide is landscape, Circle is a round badge. Preview each before printing.",
  },
  "poster-headline": {
    name: "Headline",
    body: "The large text people read first. Up to 40 characters; leave empty to hide it.",
  },
  "poster-subtitle": {
    name: "Subtitle",
    body: "Optional detail such as your web address. Up to 80 characters. The grey example text is not printed unless you type it.",
  },
  "poster-footer": {
    name: "Footer",
    body: "Tell people what to do, for example Point your camera. Up to 48 characters.",
  },
  "poster-colors": {
    name: "Poster colours",
    body: "Background and text colours for the frame. Keep them strongly contrasted; the code keeps its own colours.",
  },
} as const satisfies Record<string, { name: string; body: string }>;

export type HelpId = keyof typeof HELP;
