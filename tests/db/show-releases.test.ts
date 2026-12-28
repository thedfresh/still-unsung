import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicShowReleases } from "@/lib/data/public/show-releases";
import { pathFor } from "@/lib/data/addresses/paths";
import { getPrisma } from "@/lib/db";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, addSong, entity, testSetType } from "../support/show-builder";

// HSA-643 (data-model items 211 to 213): the releases that hold songs of a show. A public segment's
// citation to a public source of a release kind makes the song a released one. Invented data only.

const db = getPrisma();

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
});
afterAll(async () => {
  await db.$disconnect();
});

async function source(title: string, kind: string, extra: { year?: number; isPublic?: boolean; slug?: string } = {}): Promise<number> {
  const id = await entity("SOURCE", extra.isPublic ?? true);
  const kindId = (await db.sourceKind.findUniqueOrThrow({ where: { name: kind } })).id;
  await db.source.create({ data: { id, key: title.toLowerCase().replaceAll(" ", "-"), title, sourceKindId: kindId, dateYear: extra.year ?? null, slug: extra.slug ?? null } });
  return id;
}

const cite = (entityId: number, sourceId: number) => db.citation.create({ data: { entityId, sourceId } });

async function outsideId(entityId: number, system: string, value: string, isActive = true): Promise<void> {
  const linkSystemId = (await db.linkSystem.findUniqueOrThrow({ where: { name: system } })).id;
  await db.externalId.create({ data: { entityId, linkSystemId, value, isActive } });
}

/** One show: Alpha and Beta are public rows, Gamma is a hidden row. */
async function seedShow() {
  const [alpha, beta, gamma] = [await addSong("Alpha Song"), await addSong("Beta Song"), await addSong("Gamma Song")];
  const showId = await addShow({ slug: "invented-release-show", year: 1961, month: 5, day: 2 });
  const { segmentIds } = await addSetlist(showId, await testSetType("releases"), [{ workId: alpha }, { workId: beta }, { workId: gamma, isPublic: false }]);
  const show = await getPublicShow("invented-release-show", db);
  if (!show) throw new Error("the show is not public");
  return { show, alphaRow: segmentIds[0], betaRow: segmentIds[1], gammaRow: segmentIds[2] };
}

describe("the releases of a show (HSA-643)", () => {
  it("names each release once, oldest first, with one link per shown listening service that has a stored ID", async () => {
    const { alphaRow, betaRow, show } = await seedShow();
    const box = await source("Invented Box", "compilation", { year: 2018 });
    const best = await source("Invented Best Of", "compilation", { year: 2006 });
    await cite(alphaRow, box);
    await cite(betaRow, box);
    await cite(betaRow, best);
    await outsideId(box, "Tidal", "111");
    await outsideId(box, "Spotify", "abc123");
    await outsideId(box, "Apple Music", "222");
    // Not links: a service we do not show (Tidal), an ID that is no longer active, an ID that only identifies the release, and a watch link.
    await outsideId(best, "Apple Music", "999", false);
    await outsideId(box, "Wikipedia", "Invented_Box");
    await outsideId(box, "YouTube", "xyz");

    const releases = await getPublicShowReleases(show.sets, db);
    expect(releases.list).toEqual([
      { id: best, title: "Invented Best Of", year: 2006, href: null, links: [] },
      {
        id: box,
        title: "Invented Box",
        year: 2018,
        href: null,
        // Apple Music first (item 230), not the order the IDs were stored in.
        links: [
          { service: "Apple Music", url: "https://music.apple.com/album/222" },
          { service: "Spotify", url: "https://open.spotify.com/album/abc123" },
        ],
      },
    ]);
    expect(releases.bySegment.get(alphaRow)?.map((one) => one.title)).toEqual(["Invented Box"]);
    expect(releases.bySegment.get(betaRow)?.map((one) => one.title)).toEqual(["Invented Best Of", "Invented Box"]);

    // The setlist: both songs are on the box, so it is the one note with no number; Beta's own note names its other release.
    const setlist = buildShowSetlist(show.sets, new Map(), new Map(), { releases: releases.bySegment });
    expect(setlist.allReleased?.text).toBe("All songs released on Invented Box");
    expect(setlist.notes.map((note) => note.text)).toEqual(["Released on Invented Best Of"]);
  });

  it("takes an album and the release of one show; an album has no link until its page is built (`BUILT_KINDS`)", async () => {
    const { alphaRow, betaRow, show } = await seedShow();
    await cite(alphaRow, await source("Invented Album", "album", { year: 1985, slug: "invented-album" }));
    await cite(betaRow, await source("Invented Live Set", "show recording"));
    const { list } = await getPublicShowReleases(show.sets, db);
    expect(list.map((one) => [one.title, one.href, one.year])).toEqual([
      ["Invented Album", pathFor("Source", "invented-album"), 1985],
      ["Invented Live Set", null, null],
    ]);
  });

  it("gives no release for a private source, a hidden row, a source of another kind, or a citation on the show", async () => {
    const { alphaRow, gammaRow, show } = await seedShow();
    await cite(alphaRow, await source("Secret Box", "compilation", { isPublic: false }));
    await cite(alphaRow, await source("Invented Tape List", "tape list"));
    await cite(gammaRow, await source("Hidden Row Box", "compilation"));
    await cite(show.id, await source("Whole Show Box", "show recording"));
    const releases = await getPublicShowReleases(show.sets, db);
    expect(releases.list).toEqual([]);
    expect(releases.bySegment.size).toBe(0);
  });

  it("counts two citations of one release on one row once", async () => {
    const { alphaRow, show } = await seedShow();
    const box = await source("Invented Box", "compilation");
    await cite(alphaRow, box);
    await cite(alphaRow, box);
    const releases = await getPublicShowReleases(show.sets, db);
    expect(releases.bySegment.get(alphaRow)).toHaveLength(1);
  });
});
