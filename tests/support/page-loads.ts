import type { PageLimit } from "./speed-check";
import type { PrismaClient } from "@/generated/prisma/client";
import { allWorkSummaries, playIndex, workPlays, type PlayIndex } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { forShow } from "@/lib/data/setlist";
import { listPublicBandAddresses, getPublicBandPage, getPublicBandShows, listPublicBands } from "@/lib/data/public/band";
import { getPublicPersonPage, listPublicPersonAddresses } from "@/lib/data/public/person";
import { getPublicPlacePage, getPublicPlaceShows, listPublicPlaceAddresses } from "@/lib/data/public/place";
import { listPublicPlaces } from "@/lib/data/public/place-list";
import { getAdjacentPublicShows, getPublicShow, listPublicShowAddresses } from "@/lib/data/public/show";
import { getPublicSegmentDetails, getPublicShowGaps, getPublicTalkWords } from "@/lib/data/public/show-details";
import { listEveryShowCard, listPublicShowIndex, listPublicShowYears, listPublicShows, listShowCards } from "@/lib/data/public/show-list";
import { listShowsThatWereNot } from "@/lib/data/public/show-werent";
import { readTapesWanted } from "@/lib/data/public/tapes-wanted";
import { readRecentUpdates } from "@/lib/data/public/recent-updates";
import { publicBands } from "@/lib/data/shows/public-list-find";
import { loadPublicSegments } from "@/lib/data/public/show-queries";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { getPublicWorkPage, listPublicWorkAddresses } from "@/lib/data/public/work";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPublicSongPerformances, getPublicWorkPerformancesInFull } from "@/lib/data/public/work-performances";
import { BAND_VIEW_KEY, type BandView } from "@/lib/bands/band-views";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import { getPublicHome } from "@/lib/data/public/home";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { placeListParamsSchema } from "@/lib/validation/place-list";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { readSearchPage } from "@/lib/data/public/search-shows";
import { find, suggest } from "@/lib/data/search";
import { renderText } from "@/lib/data/text";
import { visibleWhere } from "@/lib/data/visibility";
import { GUIDE_SLUG, LEAK_MARK, rankedShows, rankedWorks } from "./archive-plan";
import type { RealisticArchive } from "./realistic-seed";

/**
 * What each public page loads, as one function per page: the same calls, in the same shape, as
 * the page in `src/app/(public)/`. The leak test checks every result, and the speed check times
 * every load, so both cover the same set (HSA-289).
 */
export interface PageLoad {
  name: string;
  kind: "pass" | "record";
  load: () => Promise<unknown>;
  /** The most the page may ask of the database. A change that passes it fails the speed check: cut the reads, do not raise the limit. */
  limit?: PageLimit;
}

/** The segments of each public show and of each public work, to pick a large page and a typical one. */
function counts(archive: RealisticArchive) {
  const { plan } = archive;
  return { shows: rankedShows(plan), works: rankedWorks(plan) };
}

/** The slugs of the largest public show and of the most played public work: the speed check's large record pages. */
export function largestRecords(archive: RealisticArchive): { show: string; work: string } {
  const { shows, works } = counts(archive);
  return { show: archive.plan.shows[shows[0][0]].slug, work: archive.plan.works[works[0][0]].slug };
}

/** The public page loads on the generated archive. */
export function pageLoads(db: PrismaClient, archive: RealisticArchive): PageLoad[] {
  const { plan } = archive;
  const { shows, works } = counts(archive);
  const biggestShow = plan.shows[shows[0][0]];
  const typicalShow = plan.shows[shows[Math.floor(shows.length / 2)][0]];
  const yearOnlyShow = plan.shows.find((s) => s.isPublic && s.month === null)!;
  const busiestWork = works[0][0];
  const typicalWork = works[Math.floor(works.length / 2)][0];
  const venue = plan.places.findIndex((p) => p.isPublic && p.kind === "hall");
  const band = plan.bands.findIndex((b) => b.isPublic);
  const person = plan.people.findIndex((p, i) => p.isPublic && archive.plan.members.some((m) => m.person === i));
  const songs = parseQuery(songListParamsSchema, {});
  // The home page asks for the shows on one day of the year: pick the day of a public, fully dated show.
  const dated = plan.shows.find((s) => s.isPublic && s.month !== null && s.day !== null)!;
  const today = { month: dated.month!, day: dated.day! };

  const showPage = async (slug: string, view: "compact" | "complete" | "sources") => {
    const show = await getPublicShow(slug, db);
    if (!show) return null;
    const [adjacent, details, gaps, sources, talk] = await Promise.all([
      getAdjacentPublicShows(show.id, db),
      view === "compact" ? null : getPublicSegmentDetails(show.sets, db),
      // Every view reads the gaps: the Compact view's Statistics card lists from them.
      getPublicShowGaps(show.id, db),
      view === "sources" ? getPublicShowSources(show, db) : null,
      view === "compact" ? getPublicTalkWords(show.sets, db) : null,
    ]);
    return { show, adjacent, details, gaps, sources, talk: talk ? [...talk.values()] : null };
  };
  const workPage = async (index: number, view: BandView = "dates") => {
    const work = await getPublicWorkPage(plan.works[index].slug, db);
    return { work, performances: work && (await getPublicSongPerformances(work, { [BAND_VIEW_KEY]: view }, db)) };
  };

  const placePage = async (index: number, view: BandView = "dates") => {
    const place = await getPublicPlacePage(plan.places[index].slug, db);
    return { place, shows: place && (await getPublicPlaceShows(place, { [BAND_VIEW_KEY]: view }, db)) };
  };
  const bandPage = async (view: BandView = "dates") => {
    const record = await getPublicBandPage(plan.bands[band].slug, db);
    return { band: record, shows: record && (await getPublicBandShows(record, { [BAND_VIEW_KEY]: view }, db)) };
  };

  // The two reads of HSA-290 on their own: every public band, and the segments of the biggest show.
  let biggestSetIds: number[] | null = null;
  const biggestShowSegments = async () => {
    biggestSetIds ??= (await db.set.findMany({ where: { show: { slug: biggestShow.slug } }, select: { id: true } })).map((set) => set.id);
    // Only the IDs go to the leak test: the rows hold the flags of related records that the page builder removes.
    return (await loadPublicSegments(db, biggestSetIds)).map((segment) => ({ id: segment.id }));
  };

  // A work's plays on their own: the play index is a whole-archive pass that a page reads once per
  // request, so it is read once here, outside the timed runs after the first.
  let ruler: PlayIndex | null = null;
  const busiestPlays = async () => workPlays(db, archive.ids.works[busiestWork], { anyKind: true, ruler: (ruler ??= await playIndex(db)) });

  return [
    { name: "The public bands (the chips)", kind: "record", load: () => publicBands(db) },
    { name: `The segments of one show (${shows[0][1]} segments)`, kind: "record", load: biggestShowSegments },
    // The setlist module (HSA-294): the flat rows of the largest show, with their counting marks.
    { name: `The setlist rows of one show (${shows[0][1]} segments)`, kind: "record", load: () => forShow(archive.ids.shows[shows[0][0]], db) },
    { name: "Home page and Explore (the featured cards, on this day, recently updated, the band and year counts)", kind: "pass", load: async () => [await getPublicHome(today, db), await getPublicGuidePage("home")] },
    { name: "Show index (every visible show, in order)", kind: "pass", load: () => showIndex(db) },
    { name: "Play index (counted shows with a counted play, in order)", kind: "pass", load: () => playIndex(db) },
    { name: "Song summaries (every work's times played)", kind: "pass", load: () => allWorkSummaries(db) },
    { name: `A work's plays, most played (${works[0][1]} segments; play index read before)`, kind: "record", load: busiestPlays },
    { name: "Show list", kind: "pass", load: async () => [await listEveryShowCard(db), await listPublicShowYears(db)] },
    { name: "Shows index (years and the six groups)", kind: "pass", load: () => listPublicShowIndex({ band: [] }, db) },
    // The shows page reads every listed show's full card in one pass (HSA-608).
    { name: "Shows page, every show as a full card (HSA-608)", kind: "pass", load: () => listEveryShowCard(db) },
    { name: "Show list, with a recording and a known setlist, no studio sessions", kind: "pass", load: () => listPublicShows({ ...PLAIN_SHOW_LIST, rec: true, setlist: true, kind: ["concerts", "interviews", "spoken"] }, db) },
    { name: "Show list, filtered by a band group", kind: "pass", load: () => listPublicShows({ ...PLAIN_SHOW_LIST, band: ["ad-hoc"] }, db) },
    { name: "Show list, filtered by a person", kind: "pass", load: () => listShowCards({ ...PLAIN_SHOW_LIST, who: plan.people[person].name }, db) },
    { name: `Show page, Compact view (${shows[0][1]} segments)`, kind: "record", load: () => showPage(biggestShow.slug, "compact") },
    { name: "Show page, Compact view (typical)", kind: "record", load: () => showPage(typicalShow.slug, "compact") },
    { name: "Show page, Complete view", kind: "record", load: () => showPage(biggestShow.slug, "complete") },
    { name: "Show page, Sources view", kind: "record", load: () => showPage(biggestShow.slug, "sources") },
    { name: "Show page, year-only show", kind: "record", load: () => showPage(yearOnlyShow.slug, "compact") },
    { name: "Song list", kind: "pass", limit: { queries: 18, rows: 15_500 }, load: () => listPublicSongs(songs, db) },
    { name: "Song list, searched for the leak text", kind: "pass", load: () => listPublicSongs(parseQuery(songListParamsSchema, { q: LEAK_MARK }), db) },
    { name: `Song page, most played (${works[0][1]} segments)`, kind: "record", limit: { queries: 18, rows: 3800 }, load: () => workPage(busiestWork) },
    { name: `Song page, most played, Full setlists tab (${works[0][1]} segments)`, kind: "record", limit: { queries: 30, rows: 11_500 }, load: () => workPage(busiestWork, "setlists") },
    { name: "Markdown copy of the most played song", kind: "record", load: async () => getPublicWorkPerformancesInFull((await getPublicWorkPage(plan.works[busiestWork].slug, db))!.id, db) },
    { name: "Song page, typical", kind: "record", limit: { queries: 18, rows: 2800 }, load: () => workPage(typicalWork) },
    { name: "Place list", kind: "pass", limit: { queries: 17, rows: 4600 }, load: async () => [await listPublicPlaces(parseQuery(placeListParamsSchema, {}), db)] },
    { name: "Place list, searched for the leak text", kind: "pass", load: () => listPublicPlaces(parseQuery(placeListParamsSchema, { q: LEAK_MARK }), db) },
    { name: "Place page (a venue)", kind: "record", limit: { queries: 17, rows: 1700 }, load: () => placePage(venue) },
    { name: "Place page (a venue), Full setlists tab", kind: "record", limit: { queries: 28, rows: 2200 }, load: () => placePage(venue, "setlists") },
    { name: "Place page (the country)", kind: "record", limit: { queries: 17, rows: 3900 }, load: () => placePage(0) },
    { name: "Place page (the country), Full setlists tab", kind: "record", limit: { queries: 28, rows: 16_000 }, load: () => placePage(0, "setlists") },
    { name: "Shows that weren't", kind: "pass", load: () => listShowsThatWereNot(db) },
    { name: "Hunter on tape, the Recordings view (HSA-666)", kind: "pass", load: () => readTapesWanted("recordings", db) },
    { name: "Hunter on tape, the setlist view (HSA-666)", kind: "pass", load: () => readTapesWanted("setlist", db) },
    { name: "Hunter on tape, no setlist or recording (HSA-666)", kind: "pass", load: () => readTapesWanted("none", db) },
    { name: "Recent updates, the last 90 days (HSA-655)", kind: "pass", load: () => readRecentUpdates({ kind: "all", days: 90 }, db) },
    // Search and the header box's suggestions (HSA-319): the leak text, and a private venue's name.
    { name: "Search results, for the most played song", kind: "pass", limit: { queries: 31, rows: 15_500 }, load: () => readSearchPage(plan.works[busiestWork].title, {}, db) },
    { name: "Search results, for the leak text", kind: "pass", load: () => find(LEAK_MARK, db) },
    { name: "Search results, for a private venue's name", kind: "pass", load: () => find("Private Venue", db) },
    { name: "Search suggestions, for the leak text", kind: "record", load: () => suggest(LEAK_MARK, db) },
    // A public guide page whose text links private records (HSA-319), and the guide pages the menu and the sitemap list.
    {
      name: "Guide page, with links to private records",
      kind: "record",
      load: async () => {
        const page = await db.guidePage.findFirst({ where: { slug: GUIDE_SLUG, ...visibleWhere("guidePage") }, select: { title: true, body: true } });
        return { title: page?.title, text: page ? await renderText(page.body, db) : null };
      },
    },
    { name: "Band list", kind: "pass", load: () => listPublicBands(db) },
    { name: "Band page", kind: "record", limit: { queries: 19, rows: 2400 }, load: () => bandPage() },
    { name: "Band page, Full setlists tab", kind: "record", limit: { queries: 30, rows: 3800 }, load: () => bandPage("setlists") },
    { name: "Person page", kind: "record", load: () => getPublicPersonPage(plan.people[person].slug, db) },
    {
      name: "Sitemap",
      kind: "pass",
      load: async () =>
        Promise.all([listPublicShowAddresses(db), listPublicWorkAddresses(db), listPublicBandAddresses(db), listPublicPersonAddresses(db), listPublicPlaceAddresses(db), listPublicShowYears(db)]),
    },
  ];
}
