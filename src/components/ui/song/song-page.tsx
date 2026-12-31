import type { Metadata } from "next";
import { OutsideLinks } from "@/components/ui/record/outside-links";
import { RecordPage, recordMetadata } from "@/components/ui/record/record-page";
import { RecordSections, type NarrowSection } from "@/components/ui/record/record-sections";
import { WrittenAbout } from "@/components/ui/record/written-about";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { Performances, SongViewTabs, songKeyFacts } from "@/components/ui/song/performances";
import { LyricsLinks, Releases, SongHeaderLines, SuiteParts } from "@/components/ui/song/song-sections";
import { bandViewOf, type BandView } from "@/lib/bands/band-views";
import { recordFilters } from "@/lib/data/public/record-shows";
import type { SearchParams } from "@/lib/lists/query";
import { entrySize } from "@/lib/records/entry-size";
import { songBar } from "@/lib/shows/record-bars";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicWorkPage } from "@/lib/data/public/work-types";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { songDescription } from "@/lib/data/wording";
import { workJsonLd } from "@/lib/json-ld";

// The song page, as one module that both servers draw (HSA-609): the Next.js route
// (`src/app/(public)/songs/[slug]/page.tsx`) and the plain public server (`src/public-server/`).
// Each server reads the song; everything after that is here.

/** The page's metadata. Every sort of the performances table (and an old `?page=` address) carries a canonical link to the plain address. */
export async function songPageMetadata(work: PublicWorkPage | null): Promise<Metadata> {
  const plays = work ? await getPublicWorkPerformances(work.id) : null;
  return recordMetadata("Work", work && plays && { name: work.title, slug: work.slug, summary: songDescription(work, plays) });
}

/**
 * The narrow sections of the song page: the suite's parts, the albums and other sources, "written
 * about" and the outside links. `RecordSections` leaves out each one that is empty.
 */
function narrowSections(work: PublicWorkPage): NarrowSection[] {
  const outside = work.links.filter((link) => !link.forReading);
  return [
    { key: "suite", shown: work.suite !== null || work.partOf.length > 0, section: <SuiteParts suite={work.suite} partOf={work.partOf} /> },
    { key: "releases", shown: work.sources.length > 0, section: <Releases sources={work.sources} /> },
    { key: "written-about", shown: work.writtenAbout.length > 0 || work.mentionedIn.length > 0, section: <WrittenAbout writtenAbout={work.writtenAbout} mentionedIn={work.mentionedIn} /> },
    { key: "outside", shown: outside.length > 0, section: <OutsideLinks links={outside} about="the song" /> },
  ];
}

/**
 * The page of one song (A3.2 to A3.4, HSA-252; redesigned in HSA-664). The header holds the
 * credits and the facts of the work, the lyrics link at the right, the key facts and the year
 * chart. The body: the page text, the notes and the narrow sections, then the performances. Only
 * the cite line follows them. No lyrics and no versions of the words: the text policy holds until
 * the lyrics work (HSA-199, item 88); the read keeps the versions for it.
 */
export async function SongArticle({ work, params }: { work: PublicWorkPage; params: SearchParams }) {
  const plays = await getPublicWorkPerformances(work.id);
  const facts = songKeyFacts(plays);
  const reading = work.links.some((link) => link.forReading);
  const tabbed = entrySize(plays.rows.length) === "many" && work.slug !== null;
  const shown: BandView = tabbed ? bandViewOf(params) : "dates";
  const filters = work.slug ? await recordFilters(songBar({ slug: work.slug, rows: plays.rows.length }, shown), params) : null;
  return (
    <RecordPage
      kind="Work"
      record={work}
      name={work.title}
      header={<SongHeaderLines work={work} />}
      titleAside={reading ? <LyricsLinks work={work} /> : undefined}
      facts={facts.length > 0 ? <FactTiles tiles={facts} /> : undefined}
      belowFacts={tabbed && work.slug ? <SongViewTabs slug={work.slug} view={shown} /> : undefined}
      jsonLd={(url) => workJsonLd(work, url)}
      theme={bandThemeClass({ slug: "robert-hunter" })}
      about="the song"
      foot={null}
    >
      {shown === "dates" && <RecordSections notes={work.notes} notesId="song-notes" narrow={narrowSections(work)} />}
      <Performances slug={work.slug ?? ""} plays={plays} view={shown} filters={filters} />
    </RecordPage>
  );
}
