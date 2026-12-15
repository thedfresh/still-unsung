import { notFound } from "next/navigation";
import { RecordNotes } from "@/components/ui/record-notes";
import { OutsideLinks } from "@/components/ui/record/outside-links";
import { RecordPage, recordMetadata, recordRoute } from "@/components/ui/record/record-page";
import { WrittenAbout } from "@/components/ui/show/show-foot";
import { Performances, PlaySummary, SongTiles } from "@/components/ui/song/performances";
import { CreditsLine, Releases, SongFacts, SuiteParts, songFactRows, Versions } from "@/components/ui/song/song-sections";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { WORKING_TITLE_NOTE, songLead, songSummary } from "@/lib/data/wording";
import { workJsonLd } from "@/lib/json-ld";
import { parseQuery } from "@/lib/lists/query";
import { songPageParamsSchema } from "@/lib/validation/song-list";

type Props = PageProps<"/songs/[slug]">;

/** Every page of the performances list carries a canonical link to the plain address. */
export async function generateMetadata({ params }: Props) {
  const work = await getPublicWorkPage((await params).slug);
  return recordMetadata("Work", work && { name: work.title, slug: work.slug, summary: songLead(work) });
}

/**
 * The song page (A3.2 to A3.4, HSA-252). `src/proxy.ts` gives an unknown or private slug a real
 * 404 before the page renders. The data is not cached yet (CONVENTIONS section 5). No lyrics and no
 * version wording: the text policy holds until it is decided otherwise (HSA-199, item 88).
 */
async function SongPage({ params, searchParams }: Props) {
  const work = await getPublicWorkPage((await params).slug);
  if (!work) notFound();
  const query = parseQuery(songPageParamsSchema, await searchParams);
  const plays = await getPublicWorkPerformances(work.id, query);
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
      header={
        <>
          {work.workingTitle && <p className="text-small text-body">{WORKING_TITLE_NOTE}</p>}
          {work.alsoKnownAs.length > 0 && <p className="text-small text-body">Also known as: {work.alsoKnownAs.join("; ")}</p>}
          <CreditsLine work={work} />
        </>
      }
      facts={<SongTiles plays={plays} />}
      summary={songSummary(work, plays)}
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
      <Performances plays={plays} slug={work.slug} query={query} />
    </RecordPage>
  );
}

export default recordRoute(SongPage);
