import { describe, expect, it } from "vitest";
import { HELP } from "./content";

const entries = Object.entries(HELP);

describe("HELP", () => {
  it.each(entries)("%s has a short name and body", (_id, { name, body }) => {
    expect(name.trim()).not.toBe("");
    expect(body.trim()).not.toBe("");
    expect(body.length).toBeLessThanOrEqual(240);
  });

  it("gives every topic a unique name, so trigger labels are distinct", () => {
    const names = entries.map(([, entry]) => entry.name);
    expect(new Set(names).size).toBe(names.length);
  });

  // Help is reserved for fields whose effect on scanning or on the output is not evident from the label.
  it("keeps the key topics and stays small", () => {
    expect(entries.map(([id]) => id).sort()).toEqual(
      [
        "blocks-palette",
        "content",
        "custom-path",
        "doodle-mechanism",
        "ecc",
        "halftone-strength",
        "lettering-look",
        "lettering-words",
        "logo",
        "margin",
        "message",
        "pixel-detail",
        "poster",
        "scan",
        "transform",
      ],
    );
  });
});
