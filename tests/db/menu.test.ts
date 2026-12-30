import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { linkedItems, listPathsWithContent, pagesWithContent } from "@/lib/data/menu";
import { getPrisma } from "@/lib/db";
import { MAIN_NAV } from "@/lib/site-config";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();

beforeEach(async () => {
  await resetDatabase(db);
});
afterAll(async () => {
  await db.$disconnect();
});

async function makeGuide(slug: string, isPublic: boolean, body = "Invented text."): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "GUIDE_PAGE", isPublic } });
  await db.guidePage.create({ data: { id, title: `Invented ${slug}`, body, slug } });
  return id;
}

async function makeBand(slug: string, isPublic: boolean): Promise<void> {
  const { id } = await db.entity.create({ data: { kind: "BAND", isPublic } });
  await db.band.create({ data: { id, name: `Invented Band ${slug}`, slug } });
}

const hrefs = async () => linkedItems(MAIN_NAV, await pagesWithContent()).map((item) => item.href);

describe("pages with real content (HSA-43)", () => {
  it("links only Explore when the archive has no public record and no guide page (the logo links home)", async () => {
    // Explore always has its cards: Hunter on tape, Recent updates and Shows that weren't (HSA-667).
    expect(await hrefs()).toEqual(["/explore"]);
    expect(listPathsWithContent(await pagesWithContent())).toEqual([]);
  });

  it("links a list page once it has a public record, and not for a private record", async () => {
    await makeBand("hidden", false);
    expect(await hrefs()).not.toContain("/bands");
    await makeBand("shown", true);
    expect(await hrefs()).toEqual(["/bands", "/explore"]);
    expect(listPathsWithContent(await pagesWithContent())).toEqual(["/bands"]);
  });

  it("reads Shows, Songs, Places, Bands, Explore, About, with no Guides item (plan log, 2026-12-29)", () => {
    expect(MAIN_NAV.map((item) => item.label)).toEqual(["Shows", "Songs", "Places", "Bands", "Explore", "About"]);
  });

  it("lists a guide page set public in the menu and the sitemap, and drops it when set private", async () => {
    const id = await makeGuide("about", false);
    await makeGuide("credits", true, "   ");
    await makeGuide("getting-started", true);
    let present = await pagesWithContent();
    // Private: not in the menu or the sitemap. A public page with a blank body is not either.
    expect(await hrefs()).not.toContain("/about");
    expect(present.guides.map((guide) => guide.path)).toEqual(["/guides/getting-started"]);

    await db.entity.update({ where: { id }, data: { isPublic: true } });
    present = await pagesWithContent();
    expect(await hrefs()).toContain("/about");
    expect(present.guides.map((guide) => guide.path)).toEqual(["/about", "/guides/getting-started"]);
    // No menu item links `/guides`: the guides have their cards on Explore.
    expect(await hrefs()).not.toContain("/guides");

    await db.entity.update({ where: { id }, data: { isPublic: false } });
    present = await pagesWithContent();
    expect(await hrefs()).not.toContain("/about");
    expect(present.guides.map((guide) => guide.path)).toEqual(["/guides/getting-started"]);
  });

  it("is the one check that the menu and the sitemap read", () => {
    for (const file of ["src/components/ui/site-frame.tsx", "src/app/sitemap.ts"]) {
      expect(readFileSync(file, "utf8"), file).toContain("pagesWithContent");
    }
  });
});
