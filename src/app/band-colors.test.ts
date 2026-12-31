import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BAND_THEMES } from "@/lib/band-theme";
import { contrastRatio } from "@/lib/contrast";

const CSS = readFileSync(join(__dirname, "globals.css"), "utf8");
const WHITE = "#ffffff";
const TOKENS = ["bg", "bar", "bar2", "border", "ink", "sing"] as const;

/** The `--band-*` colors of one theme class in globals.css. */
function bandColors(slug: string): Record<string, string> {
  const block = CSS.match(new RegExp(`\\.band-${slug}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/--band-([a-z0-9]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
}

describe("band colors", () => {
  it.each(BAND_THEMES.map((band) => band.slug))("gives %s every color with enough contrast", (slug) => {
    const colors = bandColors(slug);
    expect(Object.keys(colors).sort()).toEqual([...TOKENS].sort());
    for (const text of [colors.ink, colors.sing]) {
      expect(contrastRatio(text, colors.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(text, WHITE)).toBeGreaterThanOrEqual(4.5);
    }
    for (const mark of [colors.bar, colors.bar2, colors.border]) {
      expect(contrastRatio(mark, colors.bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(mark, WHITE)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the list header (HSA-681)", () => {
  // The title is the band's ink (checked above); the figures are the ink and the labels the body grey, on the band's tint.
  const token = (name: string) => CSS.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`))![1];
  it.each(BAND_THEMES.map((band) => band.slug))("keeps the figures and labels readable on the tint of %s", (slug) => {
    const { bg } = bandColors(slug);
    for (const text of ["ink", "body"]) expect(contrastRatio(token(text), bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the band's left edge (`band-stripe`)", () => {
  // `border-line` colours all four sides, so on a row it paints the band's edge grey: a row colours one side (`border-b-line`).
  it.each(["show-line", "date-entry"])("keeps the band's colour on .%s", (name) => {
    const rule = CSS.match(new RegExp(`\\.${name} \\{([^}]*)\\}`))?.[1] ?? "";
    expect(rule).toContain("border-b-line");
    expect(rule).not.toMatch(/\sborder-line(?=[\s;])/);
  });
});

describe("Roadhog (HSA-670)", () => {
  // An orange, because its gold was too close to Robert Hunter's. The test above checks its contrast: 4.5:1 as text, 3:1 as a bar.
  it("is the orange #af5800 for its text and its bars", () => {
    const colors = bandColors("roadhog");
    expect([colors.ink, colors.sing, colors.bar, colors.bar2, colors.border]).toEqual(Array(5).fill("#af5800"));
  });
});

describe("the status colours (HSA-455)", () => {
  const colour = (name: string) => CSS.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`))?.[1] ?? "";

  // Errors and warnings are small text on white, on the grey surface, and (danger buttons) white on the colour.
  it.each(["danger", "danger-dark", "warning"])("gives %s enough contrast as text on white and on the surface", (name) => {
    expect(colour(name)).not.toBe("");
    expect(contrastRatio(colour(name), WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colour(name), colour("surface"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the serif", () => {
  // Headings use the self-hosted serif through `font-display`; content never uses a serif.
  const banned = new RegExp(`(?<!-)\\b${"font"}-serif\\b`);

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? sourceFiles(join(dir, entry.name)) : /\.(tsx?|css)$/.test(entry.name) ? [join(dir, entry.name)] : [],
    );
  }

  it("is never used through the default serif utility in src/", () => {
    const users = sourceFiles(join(__dirname, "..")).filter((file) => banned.test(readFileSync(file, "utf8")));
    expect(users).toEqual([]);
  });
});
