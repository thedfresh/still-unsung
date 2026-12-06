import { randomBytes } from "node:crypto";
import { query } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { addRegionAboveTestville, seedShowList } from "../support/public-show-list-seed";
import { seedPublicShow } from "../support/public-show-seed";
import { addShow, entity } from "../support/show-builder";

/**
 * The six band themes and their bar colours from globals.css: the 6 px bar (the hero's top border)
 * and the second line (`band-bar2`, an inset shadow just inside it).
 */
const THEMES = [
  { theme: "robert-hunter", slug: "robert-hunter", hunter: true, bar: "rgb(169, 133, 56)", bar2: "rgb(169, 133, 56)" },
  { theme: "roadhog", slug: "roadhog", hunter: true, bar: "rgb(178, 134, 19)", bar2: "rgb(178, 134, 19)" },
  { theme: "comfort", slug: "comfort", hunter: true, bar: "rgb(107, 142, 35)", bar2: "rgb(90, 122, 30)" },
  { theme: "dinosaurs", slug: "dinosaurs", hunter: true, bar: "rgb(123, 44, 191)", bar2: "rgb(0, 152, 179)" },
  { theme: "ad-hoc", slug: null, hunter: true, bar: "rgb(125, 90, 128)", bar2: "rgb(74, 56, 80)" },
  { theme: "guest-appearances", slug: null, hunter: false, bar: "rgb(71, 85, 105)", bar2: "rgb(30, 41, 59)" },
] as const;

/** A public band with this slug: the one that exists, or a new invented one. A null slug makes a band with a random slug. */
async function themedBand(slug: string | null, hunter: boolean, tag: string): Promise<number> {
  const own = slug ?? `test-theme-band-${tag}`;
  const found = await query<{ id: number }>(`SELECT id FROM bands WHERE slug = $1`, [own]);
  if (found.length > 0) return found[0].id;
  const id = await entity("BAND");
  await query(`INSERT INTO bands (id, name, slug, "isHunterBand", "updatedAt") VALUES ($1, $2, $3, $4, now())`, [id, `Test Theme Band ${tag}`, own, hunter]);
  return id;
}

test.describe("public show page", () => {
  test("the Compact, Complete and Sources views pass checkPage at both widths, each with the canonical link to the plain address", async ({ page }) => {
    const fixture = await seedPublicShow();
    for (const view of ["", "?view=complete", "?view=sources"]) {
      await page.goto(`/shows/${fixture.slug}${view}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: { "": "Compact", "?view=complete": "Complete", "?view=sources": "Sources" }[view], exact: true })).toHaveAttribute("aria-current", "page");
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(new URL(canonical!).pathname + new URL(canonical!).search).toBe(`/shows/${fixture.slug}`);
      await checkPage(page, `/shows/${fixture.slug}${view}`);
    }
  });

  test("the Compact view has no song numbers, and the Complete view keeps them", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    const setlist = page.locator('section[aria-labelledby="setlist"]');
    await expect(setlist).toBeVisible();
    expect(await setlist.innerText()).not.toMatch(/\b\d+\.\s*\S/);
    await page.goto(`/shows/${fixture.slug}?view=complete`);
    await expect(page.locator('section[aria-labelledby="setlist"]')).toContainText(/1\.\s*Alpha/);
  });

  test("Compact: a guest-sung title is in the singer colour with '(sung by …)' in its name; no title is underlined until hover or focus; Performance notes name the singer", async ({ page }) => {
    const fixture = await seedPublicShow();
    const tag = fixture.slug.split("-").pop();
    // The seeded works have no song page: give two of them one, so their titles are links.
    for (const [key, title] of [["alpha", fixture.workTitles.alpha], ["beta", fixture.workTitles.beta]]) {
      await query(`UPDATE works SET slug = $2 WHERE title = $1`, [title, `test-${key}-${tag}`]);
    }
    await page.goto(`/shows/${fixture.slug}`);
    const setlist = page.locator('section[aria-labelledby="setlist"]');
    const alpha = setlist.getByRole("link", { name: new RegExp(`^${fixture.workTitles.alpha} \\(sung by ${fixture.people.singer}\\)$`) }).first();
    await expect(alpha).toBeVisible();
    const [colour, singerColour] = await alpha.evaluate((node) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--band-sing)";
      node.parentElement!.appendChild(probe);
      const out = [getComputedStyle(node).color, getComputedStyle(probe).color];
      probe.remove();
      return out;
    });
    expect(colour).toBe(singerColour);
    const beta = setlist.getByRole("link", { name: fixture.workTitles.beta, exact: true }).first();
    await expect(beta).not.toHaveAttribute("data-sung-by-other");
    const titles = setlist.locator('a[href^="/songs/"]');
    expect(await titles.count()).toBeGreaterThan(1);
    for (const line of await titles.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).textDecorationLine))) expect(line).toBe("none");
    await beta.focus();
    await expect.poll(() => beta.evaluate((node) => getComputedStyle(node).textDecorationLine)).toBe("underline");
    const notes = page.locator('section[aria-labelledby="performance-notes"]');
    await expect(notes.getByRole("listitem").filter({ hasText: fixture.people.singer })).toContainText(`Sang ${fixture.workTitles.alpha}`);
    await expect(notes.getByRole("listitem").filter({ hasText: fixture.people.songGuest })).toContainText(`Played on ${fixture.workTitles.alpha}`);
    await expect(page.locator("sup")).toHaveCount(0);
    await checkPage(page, `/shows/${fixture.slug}`);
  });

  test("the old ?view=details answers one 301 to ?view=complete", async ({ page }) => {
    const fixture = await seedPublicShow();
    const answer = await page.request.get(`/shows/${fixture.slug}?view=details`, { maxRedirects: 0 });
    expect(answer.status()).toBe(301);
    expect(answer.headers().location).toMatch(new RegExp(`/shows/${fixture.slug}\\?view=complete$`));
  });

  test("the header: the ISO date in the heading serif, the date in words under it, and the venue and town as links", async ({ page }) => {
    const fixture = await seedShowList();
    await addRegionAboveTestville(fixture);
    await page.goto(`/shows/${fixture.shows[2]}`);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(`${fixture.year}-03-01`);
    const fonts = await heading.evaluate((node) => [getComputedStyle(node).fontFamily, getComputedStyle(document.documentElement).getPropertyValue("--font-source-serif")]);
    const first = (family: string) => family.split(",")[0].trim().replace(/^["']|["']$/g, "");
    expect(first(fonts[0])).toBe(first(fonts[1]));
    const hero = page.locator("[data-band-hero]");
    await expect(hero.getByText(`March 1, ${fixture.year}`, { exact: true })).toBeVisible();
    await expect(hero.getByText(`${fixture.names.hall}, ${fixture.names.testville}, TS`).first()).toBeVisible();
    await expect(hero.getByRole("link", { name: fixture.names.hall, exact: true })).toHaveAttribute("href", `/places/${fixture.slugs.hall}`);
    await expect(hero.getByRole("link", { name: fixture.names.testville, exact: true })).toHaveAttribute("href", `/places/testville-${fixture.tag}`);
    await expect(hero).not.toContainText("Complete setlist");
  });

  test("each of the six band themes shows its bar colour, and its second line inside the bar", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The colours do not depend on the width.");
    const tag = randomBytes(4).toString("hex");
    for (const [index, theme] of THEMES.entries()) {
      const slug = `1982-01-${String(index + 10).padStart(2, "0")}-theme-${tag}`;
      await addShow({ slug, year: 1982, month: 1, day: index + 10, bandId: await themedBand(theme.slug, theme.hunter, `${tag}-${index}`) });
      await page.goto(`/shows/${slug}`);
      const hero = page.locator("[data-band-hero]");
      await expect(hero, theme.theme).toHaveClass(new RegExp(`\\bband-${theme.theme}\\b`));
      const style = await hero.evaluate((node) => {
        const css = getComputedStyle(node);
        return { color: css.borderTopColor, width: css.borderTopWidth, shadow: css.boxShadow };
      });
      expect(style.width, theme.theme).toBe("6px");
      expect(style.color, theme.theme).toBe(theme.bar);
      expect(style.shadow, theme.theme).toContain(`${theme.bar2} 0px 2px 0px 0px inset`);
    }
  });
});
