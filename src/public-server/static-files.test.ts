import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_ICONS, DISPLAY_FONT, displayFontCss } from "@/public-server/static-files";

describe("the plain server's static files", () => {
  it("use the display font as Next.js does: the same file and settings as src/app/display-font.ts", () => {
    const nextFont = readFileSync("src/app/display-font.ts", "utf8");
    expect(nextFont).toContain(`src: "../../${DISPLAY_FONT.file}"`);
    expect(nextFont).toContain(`weight: "${DISPLAY_FONT.weight}"`);
    expect(nextFont).toContain(`style: "${DISPLAY_FONT.style}"`);
    expect(nextFont).toContain(`display: "${DISPLAY_FONT.display}"`);
    expect(nextFont).toContain(`fallback: [${DISPLAY_FONT.fallback.map((name) => `"${name}"`).join(", ")}]`);
    expect(nextFont).toContain(`variable: "${DISPLAY_FONT.variable}"`);
    expect(existsSync(DISPLAY_FONT.file)).toBe(true);
  });

  it("set the display font's variable, which the stylesheet's font-display reads", () => {
    expect(readFileSync("src/app/globals.css", "utf8")).toContain(`var(${DISPLAY_FONT.variable})`);
    expect(displayFontCss("/_public/f.woff2")).toBe(
      '@font-face{font-family:"Source Serif 4";src:url(/_public/f.woff2) format("woff2");font-weight:400 600;font-style:normal;font-display:swap}:root{--font-source-serif:"Source Serif 4",Georgia,serif}',
    );
  });

  it("serve every icon of the root layout: each file is in src/app", () => {
    for (const icon of APP_ICONS) expect(existsSync(`src/app/${icon.file}`), icon.file).toBe(true);
  });
});
