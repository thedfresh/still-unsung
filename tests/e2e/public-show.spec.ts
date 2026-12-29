import { randomBytes } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";
import { checkPage } from "../support/public-page";
import { addRegionAboveTestville, seedShowList } from "../support/public-show-list-seed";
import { seedPublicShow } from "../support/public-show-seed";
import { addSegment, addSet, addShow, entity, freeDate, row, songWorkKind, testSetType } from "../support/show-builder";

/**
 * Two invented earlier shows of the fixture's band: one plays the song, one plays another song.
 * The fixture show then has a gap of 1 for the song, so a Gap cell shows a number.
 */
async function addPlaysBefore(slug: string, title: string): Promise<void> {
  const [{ bandId }] = await query<{ bandId: number | null }>(`SELECT "bandId" FROM shows WHERE slug = $1`, [slug]);
  const [{ id: workId }] = await query<{ id: number }>(`SELECT id FROM works WHERE title = $1`, [title]);
  const other = await entity("WORK");
  await row("works", ["id", "title", "workKindId"], [other, `Other ${slug}`, await songWorkKind()]);
  const setType = await testSetType(slug.split("-").pop()!);
  for (const [year, work] of [[1970, workId], [1971, other]] as const) {
    const showId = await addShow({ slug: `${year}-gap-${slug}`, year, month: 3, day: 3, bandId });
    const setId = await addSet(showId, setType);
    await addSegment(setId, "a", { workId: work });
  }
}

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

/** Sign the browser in as an invented admin: the Sources view, its tab and its link are for curators (HSA-419). */
async function signInAsCurator(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
}

test.describe("public show page", () => {
  test("the Complete, Verbose and Sources views pass checkPage at both widths, each with the canonical link to the plain address", async ({ page, context, baseURL }) => {
    await signInAsCurator(context, baseURL);
    const fixture = await seedPublicShow();
    for (const view of ["", "?view=verbose", "?view=sources"]) {
      await page.goto(`/shows/${fixture.slug}${view}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: { "": "Complete", "?view=verbose": "Verbose", "?view=sources": "Sources" }[view], exact: true })).toHaveAttribute("aria-current", "page");
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(new URL(canonical!).pathname + new URL(canonical!).search).toBe(`/shows/${fixture.slug}`);
      await checkPage(page, `/shows/${fixture.slug}${view}`);
    }
  });

  test("the Complete view has no song numbers, and the Verbose view keeps them", async ({ page }) => {
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    const setlist = page.locator('section[aria-labelledby="setlist"]');
    await expect(setlist).toBeVisible();
    expect(await setlist.innerText()).not.toMatch(/\b\d+\.\s*\S/);
    await page.goto(`/shows/${fixture.slug}?view=verbose`);
    await expect(page.locator('section[aria-labelledby="setlist"]')).toContainText(/1\.\s*Alpha/);
  });

  test("Complete: a guest-sung title is in the singer colour with '(sung by …)' in its name; no title is underlined until hover or focus; Performance notes name the singer", async ({ page }) => {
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
    // The key under the sets explains the styles this show uses, and no others (HSA-638).
    await expect(setlist.locator("[data-setlist-key]")).toHaveText("Key: Colored title: sung by someone else · †: partial");
    // Each note number in the line names a numbered note under the sets (HSA-491).
    const noteCount = await setlist.locator("[data-setlist-notes] li").count();
    const marks = await setlist.locator("sup [aria-hidden]").allTextContents();
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(Number(mark.replace(",", ""))).toBeLessThanOrEqual(noteCount);
    await checkPage(page, `/shows/${fixture.slug}`);
  });

  test("Complete: at 390 px one column in the reading order; at 1440 px two columns, the setlist's notes and talk on the left, the show's facts on the right (HSA-567)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths: 390 px and 1440 px.");
    const fixture = await seedPublicShow();
    const top = async (name: string) => (await page.getByRole("heading", { level: 2, name, exact: true }).boundingBox())!;
    // The phone order: setlist, song notes, firsts and lasts, recordings, stage talk, about this show, on stage.
    const phoneOrder = ["Setlist", "Performance notes", "Statistics", "Recordings", "Stage talk", "About this show", "Who played"];
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`/shows/${fixture.slug}`);
    const narrow = [];
    for (const name of phoneOrder) narrow.push(await top(name));
    for (let i = 1; i < narrow.length; i++) expect(narrow[i].y, `${phoneOrder[i - 1]} above ${phoneOrder[i]}`).toBeGreaterThan(narrow[i - 1].y);
    for (const box of narrow) expect(box.x).toBe(narrow[0].x);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/shows/${fixture.slug}`);
    // The left column: setlist, song notes, stage talk, in that order.
    const left = [await top("Setlist"), await top("Performance notes"), await top("Stage talk")];
    for (const box of left) expect(box.x).toBe(left[0].x);
    expect(left[0].y).toBeLessThan(left[1].y);
    expect(left[1].y).toBeLessThan(left[2].y);
    // The right column: about this show, recordings, on stage, firsts and lasts, beside the setlist.
    const right = [await top("About this show"), await top("Recordings"), await top("Who played"), await top("Statistics")];
    for (const box of right) expect(box.x).toBeGreaterThan(left[0].x + left[0].width);
    for (let i = 1; i < right.length; i++) expect(right[i].y).toBeGreaterThan(right[i - 1].y);
    // The right column starts level with the setlist, under the full-width header.
    expect(Math.abs(right[0].y - left[0].y)).toBeLessThan(2);
  });

  test("Complete: the sections of a rich show (Statistics, Recordings with a badge, Who played, the citation)", async ({ page }) => {
    const fixture = await seedPublicShow();
    const tag = fixture.slug.split("-").pop();
    const viewer = page.waitForResponse((response) => response.url().includes("/api/viewer"));
    await page.goto(`/shows/${fixture.slug}`);
    const cards = page.locator("[data-complete-view]");
    const card = (id: string) => cards.locator(`section[aria-labelledby="${id}"]`);
    await expect(card("show-stats")).not.toContainText("provisional");
    await expect(card("recordings").getByText(`SBD ${tag} recording`, { exact: true })).toHaveClass(/sr-only/);
    await expect(card("recordings").getByRole("link", { name: `Test Archive ${tag} (opens another site in a new window)` })).toBeVisible();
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
    // Signed out: no link to the Sources view (HSA-419). Wait for the viewer answer first, or the check passes before the page could show it.
    await viewer;
    await expect(page.getByRole("link", { name: "Where each fact comes from" })).toHaveCount(0);
    // The cite line is not a card (HSA-416); the tests below check its words.
    await expect(cards.getByRole("heading", { name: "Cite this page" })).toHaveCount(0);
    for (const secret of fixture.secret) expect(await page.content()).not.toContain(secret);
  });

  test("Complete: the Sources box names where the facts come from, right above More shows, with no private source (HSA-634)", async ({ page }) => {
    const fixture = await seedPublicShow();
    const tag = fixture.slug.split("-").pop();
    await page.goto(`/shows/${fixture.slug}`);
    const box = page.locator('[data-complete-view] section[aria-labelledby="sources-box"]');
    await expect(box.getByRole("heading", { name: "Sources", exact: true })).toBeVisible();
    // The poster gave the whole show; the setlist names the recording its listener heard too.
    const lines = box.getByRole("listitem");
    await expect(lines).toHaveCount(2);
    await expect(lines.first()).toHaveText(`Date/Venue: Poster ${tag}`);
    // In citation order: the listened recording was cited first.
    await expect(lines.nth(1)).toHaveText(`Setlist: SBD ${tag} recording, via Listener ${tag} · Poster ${tag}`);
    // A private contributor, a private source, its kind and its place are never named.
    await expect(box).not.toContainText("PRIVATE");
    // Desktop: in the right column; a phone: in the one column. Either way the sections drawn last there are the box, then More shows.
    const drawn = await page.locator('[data-complete-view] [data-show-column="side"] section[aria-labelledby]').evaluateAll((all) =>
      all.map((s) => ({ id: s.getAttribute("aria-labelledby"), top: s.getBoundingClientRect().top })).sort((a, b) => a.top - b.top).map((s) => s.id),
    );
    expect(drawn.slice(-2)).toEqual(["sources-box", "more-shows"]);
  });

  test("Complete: a sparse show has no empty sections, says once that it has no setlist, leads to nearby shows, and passes checkPage (HSA-567)", async ({ page }) => {
    const tag = randomBytes(4).toString("hex");
    const slug = `1983-04-05-sparse-${tag}`;
    await addShow({ slug, year: 1983, month: 4, day: 5 });
    await page.goto(`/shows/${slug}`);
    await expect(page.getByRole("heading", { level: 2, name: "Setlist", exact: true })).toBeVisible();
    for (const name of ["Statistics", "Recordings", "Sources", "About this show", "Who played", "Stage talk", "More shows"]) {
      await expect(page.getByRole("heading", { name, exact: true }), name).toHaveCount(0);
    }
    await expect(page.getByText("No setlist is known for this show.")).toHaveCount(1);
    await expect(page.getByText(/No (first documented performances|source is cited)/)).toHaveCount(0);
    const nearby = page.locator("[data-no-setlist]");
    await expect(nearby.getByRole("link", { name: "Shows in 1983", exact: true })).toHaveAttribute("href", "/shows/1983");
    await expect(nearby.getByRole("link", { name: /^‹ / })).toBeVisible();
    await checkPage(page, `/shows/${slug}`);
  });

  test("Verbose: the segment table is as wide as the page column at 1440 px; at 390 px every row is a block and nothing scrolls sideways", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "This test sets its own widths: 1440 px and 390 px.");
    const fixture = await seedPublicShow();
    await addPlaysBefore(fixture.slug, fixture.workTitles.alpha);
    const path = `/shows/${fixture.slug}?view=verbose`;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const table = page.locator("[data-segment-table] table").first();
    // Wait for the streamed body before measuring the column.
    // Every heading sorts (HSA-557); "No." carries the mark of the sort in force, the order played.
    await expect(table.getByRole("columnheader")).toHaveText([/^No\.▲$/, "What", "Who and what", "Gap", "Notes"]);
    await expect(table.getByRole("columnheader", { name: "No." })).toHaveAttribute("aria-sort", "ascending");
    const column = await page.locator("[data-show-body]").evaluate((el) => {
      const style = getComputedStyle(el);
      return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    });
    const box = (await table.boundingBox())!;
    expect(column).toBeGreaterThan(1000);
    // The table's card border takes one pixel on each side.
    expect(Math.abs(box.width - column)).toBeLessThanOrEqual(2);
    // The cards sit below the table, not beside it.
    const onStage = (await page.getByRole("heading", { level: 2, name: "On stage", exact: true }).boundingBox())!;
    expect(onStage.y).toBeGreaterThan(box.y + box.height);

    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(path);
    const displays = await page.locator("[data-segment-table] tbody tr").evaluateAll((rows) => rows.map((row) => getComputedStyle(row).display));
    expect(displays.length).toBeGreaterThan(0);
    expect(new Set(displays)).toEqual(new Set(["block"]));
    // A row with no gap shows no "Gap:" label: its empty cell is hidden (HSA-384).
    const gaps = await page
      .locator('[data-segment-table] tbody td[data-label="Gap"]')
      .evaluateAll((cells) => cells.map((cell) => ({ empty: (cell.textContent ?? "").trim() === "", display: getComputedStyle(cell).display })));
    expect(gaps.some((cell) => cell.empty)).toBe(true);
    expect(gaps.filter((cell) => cell.empty).every((cell) => cell.display === "none")).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // A Gap cell is a bare number or a first-play label: no "Gap:" and no "shows" (HSA-418).
    const words = await page.locator('[data-segment-table] tbody td[data-label="Gap"]').evaluateAll((cells) => cells.map((cell) => (cell.textContent ?? "").trim()).filter((text) => text !== ""));
    expect(words.some((text) => /^\d+$/.test(text))).toBe(true);
    for (const text of words) expect(text).toMatch(/^(\d+|First documented performance|Only documented performance|Last documented performance|Comeback)$/);
  });

  test("Sources: the claims card with the evidence comes first, then the source notes; no On stage heading", async ({ page, context, baseURL }) => {
    await signInAsCurator(context, baseURL);
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}?view=sources`);
    const claims = page.locator('section[aria-labelledby="claims"]');
    await expect(claims.getByRole("heading", { level: 2, name: "The claims and where they come from" })).toBeVisible();
    await expect(claims.locator("dt").first()).toHaveText("Date");
    await expect(claims).toContainText("Evidence:");
    await expect(page.getByRole("heading", { name: "Sources", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "On stage" })).toHaveCount(0);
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
    // Folded: only the summary shows. A click opens it, with no script needed.
    await expect(cite.locator("summary")).toBeVisible();
    await expect(cite.getByTestId("cite-citation")).toBeHidden();
    await cite.locator("summary").click();
    await expect(cite.getByTestId("cite-citation")).toContainText("Accessed");
    await expect(cite).not.toContainText("Last changed");
    await expect(cite.getByRole("button", { name: "Copy the citation" })).toBeVisible();
    await expect(cite.getByRole("link", { name: `${baseURL}/shows/${fixture.slug}` })).toHaveAttribute("href", `${baseURL}/shows/${fixture.slug}`);
    await expect(cite.getByRole("link", { name: "Citing the archive" })).toHaveAttribute("href", "/credits#citing");
    await expect(cite).not.toContainText("view=sources");
    await expect(cite).not.toContainText("\u2013");
    const citation = (await cite.getByTestId("cite-citation").textContent())!;
    const quoted = citation.match(/^"(.+)\." /)![1];
    expect(quoted).toBe((await page.title()).split(" \u2013 ")[0]);
    // The title and the address are the structured data's.
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!) as { name: string; url: string };
    expect(citation).toContain(`"${ld.name.replace(/"/g, "'")}." StillUnsung. ${ld.url}. Accessed `);
    expect(await page.getByTestId("cite-line").count()).toBe(1);
    // The words are in the HTML the server sends, with no script run.
    const html = await (await page.request.get(`/shows/${fixture.slug}`)).text();
    expect(html).toContain("Cite this page");
    expect(html).toContain("Accessed ");
    expect(html).not.toContain("Last changed");
    expect(html).toContain(`${baseURL}/shows/${fixture.slug}`);
    // Home has no cite line.
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("cite-line")).toHaveCount(0);
    expect(await (await page.request.get("/")).text()).not.toContain("Cite this page");
  });

  test("signed out: no Sources tab and no link to it, and ?view=sources shows the Complete view", async ({ page }) => {
    const fixture = await seedPublicShow();
    for (const path of [`/shows/${fixture.slug}`, `/shows/${fixture.slug}?view=verbose`, `/shows/${fixture.slug}?view=sources`]) {
      const answer = await page.goto(path);
      expect(answer!.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Let the viewer answer arrive: a signed-out reader must still see nothing of the Sources view.
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("link", { name: "Sources", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: /Where each fact comes from|full sources/ })).toHaveCount(0);
      await expect(page.locator('section[aria-labelledby="claims"]')).toHaveCount(0);
    }
    // ?view=sources is the default view: the Complete tab is the current one.
    await page.goto(`/shows/${fixture.slug}?view=sources`);
    await expect(page.getByRole("link", { name: "Complete", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.locator('section[aria-labelledby="setlist"]')).toBeVisible();
    const html = await (await page.request.get(`/shows/${fixture.slug}?view=sources`)).text();
    expect(html).not.toContain("The claims and where they come from");
  });

  test("signed in: the link, the tab and the Sources view work", async ({ page, context, baseURL }) => {
    await signInAsCurator(context, baseURL);
    const fixture = await seedPublicShow();
    await page.goto(`/shows/${fixture.slug}`);
    await expect(page.getByRole("link", { name: "Where each fact comes from" })).toHaveAttribute("href", `/shows/${fixture.slug}?view=sources`);
    await page.goto(`/shows/${fixture.slug}?view=verbose`);
    await expect(page.getByRole("link", { name: "full sources ›" })).toHaveAttribute("href", `/shows/${fixture.slug}?view=sources`);
    await page.getByRole("link", { name: "Sources", exact: true }).click();
    await expect(page).toHaveURL(/view=sources/);
    await expect(page.locator('section[aria-labelledby="claims"]')).toBeVisible();
    await expect(page.getByRole("link", { name: "Sources", exact: true })).toHaveAttribute("aria-current", "page");
  });

  test("a wikilink in a talk summary is a live link in the Verbose view, as in the Complete view (HSA-410)", async ({ page }) => {
    const fixture = await seedPublicShow();
    const slug = `linked-${fixture.slug}`;
    await query(`UPDATE works SET slug = $1 WHERE title = $2`, [slug, fixture.workTitles.beta]);
    await query(`UPDATE segments SET summary = $1 WHERE summary LIKE 'A talk about the weather%'`, [`He plays [[song:${fixture.workTitles.beta}]] next.`]);
    for (const view of ["", "?view=verbose"]) {
      await page.goto(`/shows/${fixture.slug}${view}`);
      await expect(page.getByRole("link", { name: fixture.workTitles.beta, exact: true }).and(page.locator(`a[href="/songs/${slug}"]`)).first()).toBeVisible();
      await expect(page.getByText("[[song:")).toHaveCount(0);
    }
  });

  test("the old view names answer one 301: details to ?view=verbose, compact and complete to the plain address, which opens a page", async ({ page }) => {
    const fixture = await seedPublicShow();
    const answer = await page.request.get(`/shows/${fixture.slug}?view=details`, { maxRedirects: 0 });
    expect(answer.status()).toBe(301);
    expect(answer.headers().location).toMatch(new RegExp(`/shows/${fixture.slug}\\?view=verbose$`));
    for (const view of ["compact", "complete"]) {
      const old = await page.request.get(`/shows/${fixture.slug}?view=${view}`, { maxRedirects: 0 });
      expect(old.status(), view).toBe(301);
      expect(old.headers().location, view).toMatch(new RegExp(`/shows/${fixture.slug}$`));
      const opened = await page.goto(`/shows/${fixture.slug}?view=${view}`);
      expect(opened!.status(), view).toBe(200);
      await expect(page.getByRole("link", { name: "Complete", exact: true })).toHaveAttribute("aria-current", "page");
    }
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

  test("a song Hunter sat out stays in its place in grey with its footnote; a set he sat out is grey with no footnote per row; axe is clean (HSA-400)", async ({ page }) => {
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

    await page.goto(`/shows/${slug}?view=verbose`);
    const satOutRow = page.locator(`tr#segment-${satOutId}`);
    await expect(satOutRow).toHaveAttribute("data-muted", "true");
    await expect(satOutRow).toContainText("Hunter did not perform on this song.");
    const setRow = page.locator(`tr#segment-${setSongId}`);
    await expect(setRow).toHaveAttribute("data-muted", "true");
    await expect(setRow).not.toContainText("Hunter did not perform");
    await checkPage(page, `/shows/${slug}?view=verbose`);
  });
});

/** Robert Hunter's person record by his key, made once when the database has none. */
async function hunterId(): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM people WHERE key = 'robert-hunter'`);
  if (found.length > 0) return found[0].id;
  const id = await entity("PERSON");
  await query(`INSERT INTO people (id, name, key, "updatedAt") VALUES ($1, 'Robert Hunter', 'robert-hunter', now()) ON CONFLICT (key) DO NOTHING`, [id]);
  return (await query<{ id: number }>(`SELECT id FROM people WHERE key = 'robert-hunter'`))[0].id;
}
