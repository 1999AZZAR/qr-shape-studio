export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface Box {
  width: number;
  height: number;
}

export interface Placement {
  top: number;
  left: number;
  /** Set only when the panel must shrink (and scroll) to stay clear of its trigger. */
  maxHeight?: number;
}

export const SHEET_BREAKPOINT = 640;
export const EDGE = 8;
const GAP = 4;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

export function isSheetViewport(width: number): boolean {
  return width <= SHEET_BREAKPOINT;
}

/** Viewport coordinates for a fixed-position help panel that never covers its trigger. */
export function placePopover(anchor: AnchorRect, panel: Box, viewport: Box): Placement {
  if (isSheetViewport(viewport.width)) {
    const bottomTop = viewport.height - EDGE - panel.height;
    if (anchor.bottom + GAP <= bottomTop) {
      return { top: bottomTop, left: EDGE };
    }
    const roomAbove = anchor.top - GAP - EDGE;
    const roomBelow = viewport.height - anchor.bottom - GAP - EDGE;
    if (panel.height <= roomAbove) {
      return { top: EDGE, left: EDGE };
    }
    return roomAbove >= roomBelow
      ? { top: EDGE, left: EDGE, maxHeight: Math.max(0, roomAbove) }
      : { top: anchor.bottom + GAP, left: EDGE, maxHeight: Math.max(0, roomBelow) };
  }

  const left = clamp((anchor.left + anchor.right - panel.width) / 2, EDGE, viewport.width - panel.width - EDGE);
  const roomBelow = viewport.height - anchor.bottom - GAP - EDGE;
  const roomAbove = anchor.top - GAP - EDGE;
  if (panel.height <= roomBelow) {
    return { top: Math.max(EDGE, anchor.bottom + GAP), left };
  }
  if (panel.height <= roomAbove) {
    return { top: Math.min(anchor.top - GAP - panel.height, viewport.height - EDGE - panel.height), left };
  }
  return roomBelow >= roomAbove
    ? { top: anchor.bottom + GAP, left, maxHeight: Math.max(0, roomBelow) }
    : { top: EDGE, left, maxHeight: Math.max(0, roomAbove) };
}
