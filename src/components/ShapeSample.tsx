import type { DotShape } from "../core/qr";
import { circleRing, facetedRing, renderModule, roundedRing, squareRing } from "../core/qr/svg";

const PATTERN = [
  [0, 0],
  [1, 0],
  [2, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [1, 1],
];
const RINGS = { square: squareRing, rounded: roundedRing, circle: circleRing, diamond: facetedRing } as const;

function sample(viewBox: string, markup: string) {
  // Markup comes from the renderer's own shape functions, never from user input.
  return <svg className="sample" viewBox={viewBox} aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />;
}

export function DotSample({ shape }: { shape: Exclude<DotShape, "custom"> }) {
  return sample("0 0 3 3", PATTERN.map(([x, y]) => renderModule(shape, x, y, 1)).join(""));
}

export function EyeSample({ shape }: { shape: keyof typeof RINGS }) {
  return sample("0 0 7 7", `<path fill-rule="evenodd" d="${RINGS[shape](0, 0, 1)}"/>`);
}
