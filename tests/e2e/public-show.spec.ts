import { randomBytes } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { addRegionAboveTestville, seedShowList } from "../support/public-show-list-seed";
import { seedPublicShow } from "../support/public-show-seed";
import { addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

// Each test runs at phone, tablet and desktop widths (the projects in playwright.config.ts).
// The tests for desktop only are in public-show.desktop.spec.ts.

/** Sign the browser in as an invented admin: the Sources view, its tab and its link are for curators (HSA-419). */
async function signInAsCurator(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
}

test.describe("public show page", () => {
  // One test per view: checkPage scans each at four widths, and three views in one test do not fit
  // the 15 s limit (docs/TESTING.md → Speed).
  for (const [name, view] of [["Compact", ""], ["Complete", "?view=complete"], ["Sources", "?view=sources"]] as const) {
    test(`the ${name} view passes checkPage at every width, with the canonical link to the plain address`, async ({ page, context, baseURL }) => {
      await signInAsCurator(context, baseURL);
      const fixture = await seedPublicShow();
      await page.goto(`/shows/${fixture.slug}${view}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(new URL(canonical!).pathname + new URL(canonical!).search).toBe(`/shows/${fixture.slug}`);
      await checkPage(page, `/shows/${fixture.slug}${view}`);
    });
  }

  test("the Compact view has no song numbers, and the Complete view keeps them", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    const setlist = page.locator('section[aria-labelledby="setlist"]');
    await expect(setlist).toBeVisible();
    // A song number starts its line. A note's random tag can end in digits and a full stop (HSA-542).
    expect(await setlist.innerText()).not.toMatch(/^\s*\d+\.\s*\S/m);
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
    // A guest who only played has no card here: Who played names them (HSA-418).
    await expect(notes).not.toContainText(fixture.people.songGuest);
    await expect(notes).not.toContainText("Played on");
    // Each note number in the line names a numbered note under the sets (HSA-491).
    const noteCount = await setlist.locator("[data-setlist-notes] li").count();
    const marks = await setlist.locator("sup [aria-hidden]").allTextContents();
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(Number(mark.replace(",", ""))).toBeLessThanOrEqual(noteCount);
    await checkPage(page, `/shows/${fixture.slug}`);
  });

  test("Compact: the cards of a rich show (Statistics, Recordings with a badge, Who played, Sources and credits, the citation)", async ({ page }) => {
    const fixture = await seedPublicShow();
    const tag = fixture.slug.split("-").pop();
    const viewer = page.waitForResponse((response) => response.url().includes("/api/viewer"));
    await page.goto(`/shows/${fixture.slug}`);
    const cards = page.locator("[data-show-cards]");
    const card = (id: string) => cards.locator(`section[aria-labelledby="${id}"]`);
    await expect(card("show-stats")).not.toContainText("provisional");
    await expect(card("recordings").getByText(`SBD ${tag} recording`, { exact: true })).toHaveClass(/sr-only/);
    await expect(card("recordings").getByRole("link", { name: `Test Archive ${tag} (opens another site)` })).toBeVisible();
    // The source text stays in the admin: the page shows the type, the links and the length (user, 2026-12-08).
    await expect(card("recordings").getByText(`Invented source ${tag}`)).toHaveCount(0);
    const who = card("lineup").getByRole("listitem");
    await expect(who.filter({ hasText: fixture.people.showGuest })).toHaveText(`with ${fixture.people.showGuest}`);
    // A guest with an instrument and a doubt, and a guest of one song with where they played.
    await expect(who.filter({ hasText: fixture.people.doubtGuest })).toHaveText(`possibly with ${fixture.people.doubtGuest} on ${fixture.people.instrument}`);
    await expect(who.filter({ hasText: fixture.people.songGuest })).toHaveText(`with ${fixture.people.songGuest} on ${fixture.people.instrument}, on ${fixture.workTitles.alpha}`);
    await expect(who.last()).toContainText(fixture.people.songGuest);
    await expect(who.first()).toContainText(fixture.people.member);
    await expect(card("lineup")).not.toContainText(", guest");
    await expect(card("lineup")).not.toContainText("From the band");
    await expect(card("sources-and-credits")).toContainText(`Poster ${tag}`);
    await expect(card("sources-and-credits")).toContainText(`From Listener ${tag}`);
    await expect(card("sources-and-credits")).not.toContainText("No source is cited");
    // Signed out: no link to the Sources view (HSA-419). Wait for the viewer answer first, or the check passes before the page could show it.
    await viewer;
    await expect(page.getByRole("link", { name: "Where each fact comes from" })).toHaveCount(0);
    // The cite line is not a card (HSA-416); the tests below check its words.
    await expect(cards.getByRole("heading", { name: "How to cite this page" })).toHaveCount(0);
    for (const secret of fixture.secret) expect(await page.content()).not.toContain(secret);
  });

  test("Compact: a sparse show has no Recordings heading, says it has no statistics and no source, and passes checkPage", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const slug = `1983-04-05-sparse-${tag}`;
    await addShow({ slug, year: 1983, month: 4, day: 5 });
    await page.goto(`/shows/${slug}`);
    await expect(page.getByRole("heading", { level: 2, name: "Statistics", exact: true })).toBeVisible();
    await expect(page.getByText("No first documented performances or comebacks at this show.")).toBeVisible();
    await expect(page.getByText("No source is cited for this show yet.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recordings" })).toHaveCount(0);
    await checkPage(page, `/shows/${slug}`);
  });

  test("Sources: the claims card with the evidence comes first, then the source notes; no Who played heading", async ({ page, context, baseURL }) => {
    await signInAsCurator(context, baseURL);
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}?view=sources`);
    const claims = page.locator('section[aria-labelledby="claims"]');
    await expect(claims.getByRole("heading", { level: 2, name: "The claims and where they come from" })).toBeVisible();
    await expect(claims.locator("dt").first()).toHaveText("Date");
    await expect(claims).toContainText("Evidence:");
    await expect(page.getByRole("heading", { name: "Sources", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Who played" })).toHaveCount(0);
    const [top, notes] = [(await claims.boundingBox())!, (await page.locator('section[aria-labelledby="sources"]').boundingBox())!];
    expect(top.y).toBeLessThan(notes.y);
    // Every footnote has a mark on the page (HSA-384).
    const numbers = await page.locator('section[aria-labelledby="sources"] ol > li').evaluateAll((items) => items.map((item) => item.id.replace("source-", "")));
    for (const n of numbers) {
      await expect(page.locator(`a[href="#source-${n}"]`).first()).toBeAttached();
    }
  });

  test("the cite line: canonical address, the page's own name, in the HTML before JS, not on home", async ({ page, context, baseURL }) => {
    await signInAsCurator(context, baseURL);
    const fixture = await seedPublicShow();
    // On the Sources view the cited address is the plain show address, not `?view=sources`, and the title has no site suffix.
    await page.goto(`/shows/${fixture.slug}?view=sources`);
    const cite = page.getByTestId("cite-line");
    await expect(cite).toContainText("How to cite this page:");
    await expect(cite.getByRole("link")).toHaveAttribute("href", `${baseURL}/shows/${fixture.slug}`);
    await expect(cite).not.toContainText("view=sources");
    await expect(cite).not.toContainText("\u2013");
    const quoted = (await cite.textContent())!.match(/\u201c(.+)\u201d/)![1];
    expect(quoted).toBe((await page.title()).split(" \u2013 ")[0]);
    expect(await page.getByTestId("cite-line").count()).toBe(1);
    // The words are in the HTML the server sends, with no script run.
    const html = await (await page.request.get(`/shows/${fixture.slug}`)).text();
    expect(html).toContain("How to cite this page:");
    expect(html).toContain(`${baseURL}/shows/${fixture.slug}`);
    // Home has no cite line.
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("cite-line")).toHaveCount(0);
    expect(await (await page.request.get("/")).text()).not.toContain("How to cite this page");
  });

  test("signed out: no Sources tab and no link to it, and ?view=sources shows the Compact view", async ({ page }) => {
    const fixture = await seedPublicShow();
    for (const path of [`/shows/${fixture.slug}`, `/shows/${fixture.slug}?view=complete`, `/shows/${fixture.slug}?view=sources`]) {
      const answer = await page.goto(path);
      expect(answer!.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Let the viewer answer arrive: a signed-out reader must still see nothing of the Sources view.
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("link", { name: "Sources", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: /Where each fact comes from|full sources/ })).toHaveCount(0);
      await expect(page.locator('section[aria-labelledby="claims"]')).toHaveCount(0);
    }
    // ?view=sources is the default view: the Compact tab is the current one.
    await page.goto(`/shows/${fixture.slug}?view=sources`);
    await expect(page.getByRole("link", { name: "Compact", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.locator('section[aria-labelledby="setlist"]')).toBeVisible();
    const html = await (await page.request.get(`/shows/${fixture.slug}?view=sources`)).text();
    expect(html).not.toContain("The claims and where they come from");
  });

  test("signed in: the link, the tab and the Sources view work", async ({ page, context, baseURL }) => {
    await signInAsCurator(context, baseURL);
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    await expect(page.getByRole("link", { name: "Where each fact comes from" })).toHaveAttribute("href", `/shows/${fixture.slug}?view=sources`);
    await page.goto(`/shows/${fixture.slug}?view=complete`);
    await expect(page.getByRole("link", { name: "full sources ›" })).toHaveAttribute("href", `/shows/${fixture.slug}?view=sources`);
    await page.getByRole("link", { name: "Sources", exact: true }).click();
    await expect(page).toHaveURL(/view=sources/);
    await expect(page.locator('section[aria-labelledby="claims"]')).toBeVisible();
    await expect(page.getByRole("link", { name: "Sources", exact: true })).toHaveAttribute("aria-current", "page");
  });

  test("a wikilink in a talk summary is a live link in the Complete view, as in the Show view (HSA-410)", async ({ page }) => {
    const fixture = await seedPublicShow();
    const slug = `linked-${fixture.slug}`;
    await query(`UPDATE works SET slug = $1 WHERE title = $2`, [slug, fixture.workTitles.beta]);
    await query(`UPDATE segments SET summary = $1 WHERE summary LIKE 'A talk about the weather%'`, [`He plays [[song:${fixture.workTitles.beta}]] next.`]);
    for (const view of ["", "?view=complete"]) {
      await page.goto(`/shows/${fixture.slug}${view}`);
      await expect(page.getByRole("link", { name: fixture.workTitles.beta, exact: true }).and(page.locator(`a[href="/songs/${slug}"]`)).first()).toBeVisible();
      await expect(page.getByText("[[song:")).toHaveCount(0);
    }
  });

  test("the old ?view=details answers one 301 to ?view=complete", async ({ page }) => {
    const fixture = await seedPublicShow();
    const answer = await page.request.get(`/shows/${fixture.slug}?view=details`, { maxRedirects: 0 });
    expect(answer.status()).toBe(301);
    expect(answer.headers().location).toMatch(new RegExp(`/shows/${fixture.slug}\\?view=complete$`));
  });

  test("the header: the date once, in words, in the heading serif, and the venue and town as links", async ({ page }) => {
    const fixture = await seedShowList();
    await addRegionAboveTestville(fixture);
    await page.goto(`/shows/${fixture.shows[2]}`);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(`March 1, ${fixture.year}`);
    const fonts = await heading.evaluate((node) => [getComputedStyle(node).fontFamily, getComputedStyle(document.documentElement).getPropertyValue("--font-source-serif")]);
    const first = (family: string) => family.split(",")[0].trim().replace(/^["']|["']$/g, "");
    expect(first(fonts[0])).toBe(first(fonts[1]));
    const hero = page.locator("[data-band-hero]");
    await expect(hero.getByText(`March 1, ${fixture.year}`)).toHaveCount(1);
    await expect(hero.getByText(/[0-9]+ songs?/)).toHaveCount(0);
    await expect(page.getByText(/^The archive records /)).toHaveCount(0);
    await expect(hero.getByText(`${fixture.names.hall}, ${fixture.names.testville}, TS`).first()).toBeVisible();
    await expect(hero.getByRole("link", { name: fixture.names.hall, exact: true })).toHaveAttribute("href", `/places/${fixture.slugs.hall}`);
    await expect(hero.getByRole("link", { name: fixture.names.testville, exact: true })).toHaveAttribute("href", `/places/testville-${fixture.tag}`);
    await expect(hero).not.toContainText("Complete setlist");
  });

  // HSA-400, in two tests: each checkPage scans at four widths, and two in one test do not fit the
  // 15 s limit (docs/TESTING.md → Speed).
  test("Compact: a song Hunter sat out stays in its place in grey with its footnote; a set he sat out is grey; axe is clean (HSA-400)", async ({ page }) => {
    const { slug, satOutId, kept, satOut, setSong } = await seedSatOut();
    const MUTED = "rgb(107, 114, 128)";
    await page.goto(`/shows/${slug}`);
    const setlist = page.locator('section[aria-labelledby="setlist"]');
    await expect(setlist).toContainText(new RegExp(`${kept}, ${satOut}`));
    await expect(setlist.locator(`#segment-${satOutId}`)).toHaveAttribute("data-sat-out", "true");
    await expect(setlist.getByRole("link", { name: satOut, exact: true })).toHaveCSS("color", MUTED);
    await expect(setlist.getByRole("link", { name: kept, exact: true })).not.toHaveCSS("color", MUTED);
    await expect(setlist.getByRole("link", { name: setSong, exact: true })).toHaveCSS("color", MUTED);
    await expect(page.locator("[data-sat-out-line]")).toHaveText(`Hunter did not perform on: ${satOut}.`);
    await checkPage(page, `/shows/${slug}`);
  });

  test("Complete: a song Hunter sat out is grey with its note; a set he sat out is grey with no note per row; axe is clean (HSA-400)", async ({ page }) => {
    const { slug, satOutId, setSongId } = await seedSatOut();
    await page.goto(`/shows/${slug}?view=complete`);
    const satOutRow = page.locator(`tr#segment-${satOutId}`);
    await expect(satOutRow).toHaveAttribute("data-muted", "true");
    await expect(satOutRow).toContainText("Hunter did not perform on this song.");
    const setRow = page.locator(`tr#segment-${setSongId}`);
    await expect(setRow).toHaveAttribute("data-muted", "true");
    await expect(setRow).not.toContainText("Hunter did not perform");
    await checkPage(page, `/shows/${slug}?view=complete`);
  });
});

/**
 * An invented show where Hunter sat out one song of the first set ("Sat Out") and the whole second
 * set ("Set Song"). "Kept" is the song he played.
 */
async function seedSatOut() {
  const tag = randomBytes(4).toString("hex");
  const hunter = await hunterId();
  const song = await songWorkKind();
  const work = async (title: string) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId"], [id, `${title} ${tag}`, `test-${title.toLowerCase()}-${tag}`, song]);
    return `${title} ${tag}`;
  };
  const [kept, satOut, setSong] = [await work("Kept"), await work("Sat Out"), await work("Set Song")];
  const workId = async (title: string) => (await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [title]))[0].id;
  const date = await freeDate();
  const slug = `sat-out-${tag}`;
  const showId = await addShow({ slug, ...date });
  const first = await addSet(showId, await testSetType(tag), 1);
  await addSegment(first, "a", { workId: await workId(kept) });
  const satOutId = await addSegment(first, "b", { workId: await workId(satOut) });
  const absent = async (level: "segmentId" | "setId", id: number) => row("lineup_entries", ["id", "personId", level, "absent"], [await entity("LINEUP_ENTRY"), hunter, id, true]);
  await absent("segmentId", satOutId);
  const second = await addSet(showId, await testSetType(`${tag}b`), 2);
  const setSongId = await addSegment(second, "a", { workId: await workId(setSong) });
  await absent("setId", second);
  return { slug, satOutId, setSongId, kept, satOut, setSong };
}

/** Robert Hunter's person record by his key, made once when the database has none. */
async function hunterId(): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM people WHERE key = 'robert-hunter'`);
  if (found.length > 0) return found[0].id;
  const id = await entity("PERSON");
  await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, 'Robert Hunter', 'robert-hunter', now()) ON CONFLICT (key) DO NOTHING`, [id]);
  return (await query<{ id: number }>(`SELECT id FROM people WHERE key = 'robert-hunter'`))[0].id;
}
