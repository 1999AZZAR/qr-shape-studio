import { describe, expect, it } from "vitest";
import { placePopover } from "./position";

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const panel = { width: 320, height: 120 };
const anchorAt = (left: number, top: number) => ({ left, top, right: left + 44, bottom: top + 44 });

describe("placePopover", () => {
  it("opens below the trigger, centred on it", () => {
    expect(placePopover(anchorAt(600, 100), panel, desktop)).toEqual({ top: 148, left: 462 });
  });

  it("flips above when there is no room below", () => {
    expect(placePopover(anchorAt(600, 820), panel, desktop)).toEqual({ top: 696, left: 462 });
  });

  it("clamps to the left and right edges", () => {
    expect(placePopover(anchorAt(0, 100), panel, desktop).left).toBe(8);
    expect(placePopover(anchorAt(1396, 100), panel, desktop).left).toBe(1112);
  });

  it("docks as a bottom sheet on narrow screens", () => {
    expect(placePopover(anchorAt(300, 100), { width: 374, height: 160 }, phone)).toEqual({ top: 676, left: 8 });
  });

  it("docks at the top when the bottom sheet would cover the trigger", () => {
    expect(placePopover(anchorAt(300, 760), { width: 374, height: 160 }, phone)).toEqual({ top: 8, left: 8 });
  });

  it("shrinks rather than covering the trigger when neither side fits", () => {
    const short = { width: 900, height: 300 };
    const anchor = anchorAt(400, 128);
    const placed = placePopover(anchor, { width: 320, height: 200 }, short);
    expect(placed.maxHeight).toBe(116);
    expect(placed.top).toBeGreaterThanOrEqual(anchor.bottom);
  });
});
