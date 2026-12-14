import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { KIND_ROLES, STATE_ROLES } from "@/lib/colour-roles";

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

  it("keeps text readable on the ground: ink, body and ground-muted (muted grey is for white cards only)", () => {
    for (const text of ["ink", "body", "ground-muted"]) expect(contrastRatio(colour(text), colour("ground"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("muted"), WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("muted"), colour("panel"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a field's edge at 3:1 on white and on the panel", () => {
    expect(contrastRatio(colour("field-line"), WHITE)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colour("field-line"), colour("panel"))).toBeGreaterThanOrEqual(3);
  });

  it("keeps the ground a darker sand than the white card and the panel", () => {
    expect(contrastRatio(colour("ground"), WHITE)).toBeGreaterThan(1.2);
    expect(contrastRatio(colour("ground"), colour("panel"))).toBeGreaterThan(1.15);
  });

  it("keeps gold only as the fill of Save: ink text on it is readable, and gold-darker under the pointer takes white text", () => {
    expect(contrastRatio(colour("ink"), colour("gold"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(WHITE, colour("gold-darker"))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour("gold-darker"), WHITE)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the heading tints of the admin cards (HSA-525)", () => {
  it("names five kinds: how it was played, words sung, notes, sources and facts", () => {
    expect(KIND_ROLES.map((role) => role.token)).toEqual(["played", "words", "notes", "sources", "facts"]);
  });

  it.each(KIND_ROLES.map((role) => role.token))("defines the %s tint and holds its ink at 4.5:1 on the tint and on white", (token) => {
    const ink = colour(`kind-${token}`);
    const tint = colour(`kind-${token}-tint`);
    expect(ink).not.toBe("");
    expect(tint).not.toBe("");
    expect(contrastRatio(ink, tint)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ink, WHITE)).toBeGreaterThanOrEqual(4.5);
  });

  it("gives each kind its own tint", () => {
    const tints = KIND_ROLES.map((role) => colour(`kind-${role.token}-tint`));
    expect(new Set(tints).size).toBe(tints.length);
  });

  it("leaves gold out of every tint and ink: gold is for Save only", () => {
    for (const role of KIND_ROLES) {
      expect(colour(`kind-${role.token}`)).not.toBe(colour("gold"));
      expect(colour(`kind-${role.token}-tint`)).not.toBe(colour("gold"));
    }
  });
});
