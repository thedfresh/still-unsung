import type { Metadata } from "next";
import { RecordNotes } from "@/components/ui/record-notes";
import { OutsideLinks } from "@/components/ui/record/outside-links";
import { RecordPage, recordMetadata } from "@/components/ui/record/record-page";
import { WrittenAbout } from "@/components/ui/record/written-about";
import { Performances, PlaySummary, SongTiles } from "@/components/ui/song/performances";
import { CreditsLine, Releases, SongFacts, SuiteParts, songFactRows, Versions } from "@/components/ui/song/song-sections";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicWorkPage } from "@/lib/data/public/work-types";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { WORKING_TITLE_NOTE, songDescription } from "@/lib/data/wording";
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
 * The page of one song (A3.2 to A3.4, HSA-252), with its performances. No lyrics and no version
 * wording: the text policy holds until it is decided otherwise (HSA-199, item 88).
 */
export async function SongArticle({ work }: { work: PublicWorkPage }) {
  const plays = await getPublicWorkPerformances(work.id);
  const foot = {
    start: (
      <div className="flex flex-col gap-6">
        <SuiteParts suite={work.suite} partOf={work.partOf} />
        <Versions versions={work.versions} />
      </div>
    ),
    end: (
      <div className="flex flex-col gap-6">
        <Releases sources={work.sources} />
        <WrittenAbout writtenAbout={work.writtenAbout} mentionedIn={work.mentionedIn} />
        <OutsideLinks links={work.links.filter((link) => !link.forReading)} about="the song" />
      </div>
    ),
  };
  return (
    <RecordPage
      kind="Work"
      record={work}
      name={work.title}
      summary={songDescription(work, plays)}
      header={
        <>
          {work.workingTitle && <p className="text-small text-body">{WORKING_TITLE_NOTE}</p>}
          {work.alsoKnownAs.length > 0 && <p className="text-small text-body">Also known as: {work.alsoKnownAs.join("; ")}</p>}
          <CreditsLine work={work} />
        </>
      }
      facts={<SongTiles plays={plays} />}
      jsonLd={(url) => workJsonLd(work, url)}
      theme={bandThemeClass({ slug: "robert-hunter" })}
      about="the song"
      foot={foot}
    >
      <PlaySummary plays={plays} />
      {/* The notes use the full width when no facts sit beside them. */}
      <div className={`grid grid-cols-1 gap-6 ${work.notes.length > 0 && songFactRows(work).length > 0 ? "md:grid-cols-2" : ""}`}>
        <RecordNotes notes={work.notes} id="song-notes" />
        <SongFacts work={work} />
      </div>
      <Performances plays={plays} />
    </RecordPage>
  );
}
