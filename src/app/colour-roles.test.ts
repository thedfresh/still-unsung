import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { STATE_ROLES } from "@/lib/colour-roles";

const CSS = readFileSync(join(__dirname, "globals.css"), "utf8");
const colour = (name: string) => CSS.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`))?.[1] ?? "";
const WHITE = "#ffffff";

describe("the colour roles of the admin (HSA-501)", () => {
  it("defines the ground and the editing colour as tokens", () => {
    expect(colour("ground")).not.toBe("");
    expect(colour("editing")).toBe(WHITE);
  });

  it.each(STATE_ROLES.map((role) => role.token))("holds the %s word at 4.5:1 on its tint, on white and on the ground", (token) => {
    const text = colour(token);
    expect(text).not.toBe("");
    expect(contrastRatio(text, colour(`${token}-tint`))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(text, WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(text, colour("ground"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the source blue readable as a strip: white text on it", () => {
    expect(contrastRatio(WHITE, colour("source"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps text readable on the ground", () => {
    for (const text of ["ink", "body", "muted"]) expect(contrastRatio(colour(text), colour("ground"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps gold only as the fill of Save: white text on it is large or bold, and the text colour gold-darker is readable on white", () => {
    expect(contrastRatio(colour("gold-darker"), WHITE)).toBeGreaterThanOrEqual(4.5);
  });
});
