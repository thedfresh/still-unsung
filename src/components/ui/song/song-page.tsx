import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RecordNotes } from "@/components/ui/record-notes";
import { OutsideLinks } from "@/components/ui/record/outside-links";
import { RecordPage, recordMetadata } from "@/components/ui/record/record-page";
import { WrittenAbout } from "@/components/ui/record/written-about";
import { FactTiles } from "@/components/ui/record/fact-tiles";
import { Performances, songKeyFacts } from "@/components/ui/song/performances";
import { LyricsLinks, Releases, SongHeaderLines, SuiteParts } from "@/components/ui/song/song-sections";
import { YearChartBars } from "@/components/ui/song/year-chart";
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
 * The narrow sections of the song page, each with something to show: the suite's parts, the
 * albums and other sources, "written about" and the outside links. Each is left out when empty.
 */
function narrowSections(work: PublicWorkPage): { key: string; section: ReactNode }[] {
  const outside = work.links.filter((link) => !link.forReading);
  return [
    { key: "suite", shown: work.suite !== null || work.partOf.length > 0, section: <SuiteParts suite={work.suite} partOf={work.partOf} /> },
    { key: "releases", shown: work.sources.length > 0, section: <Releases sources={work.sources} /> },
    { key: "written-about", shown: work.writtenAbout.length > 0 || work.mentionedIn.length > 0, section: <WrittenAbout writtenAbout={work.writtenAbout} mentionedIn={work.mentionedIn} /> },
    { key: "outside", shown: outside.length > 0, section: <OutsideLinks links={outside} about="the song" /> },
  ].filter((one) => one.shown);
}

/**
 * The notes and the narrow sections, before the performances (HSA-664). One note stops at a
 * reading width (about 700 px); two or more take the whole row in two columns on a wide screen.
 * The narrow sections sit beside a single note, or beside each other. On a phone, one column.
 */
function SongSections({ work }: { work: PublicWorkPage }) {
  const narrow = narrowSections(work);
  const notes = work.notes.length;
  if (notes === 0 && narrow.length === 0) return null;
  return (
    <div data-song-sections className="flex w-full flex-wrap items-start gap-x-16 gap-y-8">
      {notes > 0 && (
        <div className={notes > 1 ? "min-w-0 basis-full" : "min-w-0 max-w-full flex-[0_1_700px]"}>
          <RecordNotes notes={work.notes} id="song-notes" columns />
        </div>
      )}
      {narrow.map((one) => (
        <div key={one.key} className="min-w-0 max-w-full flex-[1_1_300px]">
          {one.section}
        </div>
      ))}
    </div>
  );
}

/**
 * The page of one song (A3.2 to A3.4, HSA-252; redesigned in HSA-664). The header holds the
 * credits and the facts of the work, the lyrics link at the right, the key facts and the year
 * chart. The body: the page text, the notes and the narrow sections, then the performances. Only
 * the cite line follows them. No lyrics and no versions of the words: the text policy holds until
 * the lyrics work (HSA-199, item 88); the read keeps the versions for it.
 */
export async function SongArticle({ work }: { work: PublicWorkPage }) {
  const plays = await getPublicWorkPerformances(work.id);
  const facts = songKeyFacts(plays);
  const reading = work.links.some((link) => link.forReading);
  return (
    <RecordPage
      kind="Work"
      record={work}
      name={work.title}
      header={<SongHeaderLines work={work} />}
      titleAside={reading ? <LyricsLinks work={work} /> : undefined}
      facts={facts.length > 0 ? <FactTiles tiles={facts} /> : undefined}
      belowFacts={plays.yearChart ? <YearChartBars chart={plays.yearChart} /> : undefined}
      jsonLd={(url) => workJsonLd(work, url)}
      theme={bandThemeClass({ slug: "robert-hunter" })}
      about="the song"
      foot={null}
    >
      <SongSections work={work} />
      <Performances plays={plays} />
    </RecordPage>
  );
}
