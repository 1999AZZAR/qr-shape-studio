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

  it("covers every field in the help inventory", () => {
    expect(entries).toHaveLength(39);
  });
});
