import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { ServiceIcon, ServiceLinks } from "@/components/ui/service-icon";
import { bandThemeClass } from "@/lib/band-theme";
import { getGuideFacts, type GuideFacts } from "@/lib/data/public/guide-blocks";
import type { AlbumListening } from "@/lib/data/sources/listening";
import { NOT_STREAMING, OUTSIDE_LINK_NOTE, UNOFFICIAL_STREAM, dateMarkWords, dateWithTime, placeLineText, publicDateMark, recordingTypeName } from "@/lib/data/wording";
import { albumTitleOf, parseGuide, type DeeperKind, type DeeperLine, type GuideChapter, type ListenBlock } from "@/lib/guide-pages/blocks";
import { publicHref } from "@/lib/record-links";
import { ARCHIVE_LINK_SYSTEM, YOUTUBE_LINK_SYSTEM, archivePlayerAddress } from "@/lib/recordings/archive-links";
import { UncertainMark } from "@/components/ui/uncertain-mark";

const Out = () => (
  <>
    <span aria-hidden="true" data-no-copy="" className="ml-1 inline-block">
      ↗
    </span>
    <span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
  </>
);

/** What the curator sees in the preview in place of a block that names nothing public. Readers see nothing there. */
function Missing({ words }: { words: string }) {
  return <p className="rounded-control bg-danger-tint p-2 font-sans text-small text-danger">{words}</p>;
}

/**
 * One recording in the margin: its date, place and type, why to play it, the player and more to
 * hear. The player is the archive's own, in a closed `<details>`: the browser asks the archive for
 * nothing until a reader opens it, and it needs no script of ours.
 */
function ListenNote({ block, number, facts, preview }: { block: ListenBlock; number: string; facts: GuideFacts; preview: boolean }) {
  const recording = facts.recordings.get(block);
  if (!recording) {
    return preview ? (
      <aside className="guide-note">
        <Missing words={`Readers do not see this recording: no public one matches ${block.show?.raw ?? "a show"} ${block.item ?? "and an archive item"}.`} />
      </aside>
    ) : null;
  }
  const { show, type, item } = recording;
  const date = publicDateMark(show.date);
  const title = block.show?.text ?? dateWithTime(date.text, show.timeText ? `${show.timeText.toLowerCase()} show` : null);
  const href = publicHref("Show", show.slug);
  const place = placeLineText(show.placeLine.slice(0, 1), show.placeCertainty);
  return (
    <aside className={`guide-note ${bandThemeClass(show.band)}`} aria-label={`Recording ${number}: ${title}`}>
      <p className="guide-number">Recording {number}</p>
      <h3>
        {href ? <Link href={href}>{title}</Link> : title}
        {block.show?.text ? null : <UncertainMark doubt={dateMarkWords(date.doubt, show)} />}
      </h3>
      <p className="guide-place">{[place, show.band?.name, type ? recordingTypeName(type) : null].filter(Boolean).join(" · ")}</p>
      {block.why ? <PublicText source={block.why} /> : null}
      <div className="guide-play">
        <details>
          <summary>
            <span>Play</span>
            <span>Close</span>
            <span className="sr-only"> the recording of {title}</span>
          </summary>
          <iframe loading="lazy" title={`Player: ${title}`} src={archivePlayerAddress(item)} allow="autoplay; fullscreen" />
        </details>
        <a href={`https://archive.org/details/${encodeURIComponent(item)}`} rel="noopener noreferrer">
          {ARCHIVE_LINK_SYSTEM}
          <Out />
        </a>
      </div>
      {block.also.map((line, i) => (
        <div key={i} className="guide-also">
          <PublicText source={line} leading={<b>Also hear </b>} />
        </div>
      ))}
    </aside>
  );
}

function AlbumLine({ album }: { album: AlbumListening }) {
  const href = publicHref("Source", album.slug);
  return (
    <li>
      <span>
        <i>{href ? <Link href={href}>{album.title}</Link> : album.title}</i> {album.year !== null ? <small>{album.year}</small> : null}
      </span>
      {album.links.length > 0 ? (
        <span className="guide-services">
          <ServiceLinks title={album.title} links={album.links} />
        </span>
      ) : album.unofficial ? (
        <a href={album.unofficial} rel="noopener noreferrer" className="guide-unofficial">
          <span className="sr-only">{album.title}: </span>
          {UNOFFICIAL_STREAM}
          <ServiceIcon service={YOUTUBE_LINK_SYSTEM} />
          <span className="sr-only"> on YouTube {OUTSIDE_LINK_NOTE}</span>
        </a>
      ) : (
        <small>{NOT_STREAMING}</small>
      )}
    </li>
  );
}

/** The groups of a Go deeper strip, in order. */
const GROUPS: readonly { title: (kinds: ReadonlySet<DeeperKind>) => string; kinds: readonly DeeperKind[] }[] = [
  { title: () => "Good Ol’ Grateful Deadcast", kinds: ["deadcast"] },
  { title: () => "Albums", kinds: ["album"] },
  { title: (kinds) => (kinds.has("read") ? (kinds.has("watch") ? "Read and watch" : "Read") : "Watch"), kinds: ["read", "watch"] },
];

function DeeperStrip({ lines, facts, preview }: { lines: readonly DeeperLine[]; facts: GuideFacts; preview: boolean }) {
  if (lines.length === 0) return null;
  return (
    <aside className="guide-deeper" aria-label="Go deeper">
      {GROUPS.map((group) => {
        const mine = lines.filter((line) => group.kinds.includes(line.kind));
        if (mine.length === 0) return null;
        const title = group.title(new Set(mine.map((line) => line.kind)));
        return (
          <section key={title} data-deeper={group.kinds[0]}>
            <h3>{title}</h3>
            <ul>
              {mine.map((line, i) => {
                if (line.kind !== "album") return <li key={i}><PublicText source={line.text} /></li>;
                const named = albumTitleOf(line);
                const album = named ? facts.albums.get(named.toLowerCase()) : undefined;
                if (album) return <AlbumLine key={i} album={album} />;
                return <li key={i}>{preview ? <Missing words={`No public album is named "${named ?? line.text}".`} /> : <PublicText source={line.text} />}</li>;
              })}
            </ul>
          </section>
        );
      })}
    </aside>
  );
}

function Chapter({ chapter, number, facts, preview }: { chapter: GuideChapter; number: number; facts: GuideFacts; preview: boolean }) {
  // Only a recording that a reader sees takes a number.
  const shown = chapter.units.flatMap((unit) => unit.listen).filter((block) => preview || facts.recordings.has(block));
  return (
    <section id={chapter.id} className="guide-chapter" aria-labelledby={`${chapter.id}-title`}>
      <h2 id={`${chapter.id}-title`}>
        <span className="guide-count">{number}</span> {chapter.title} {chapter.years ? <span className="guide-years">{chapter.years}</span> : null}
      </h2>
      {chapter.units.map((unit, i) => (
        <div key={i} className="guide-unit">
          {unit.listen.map((block, n) => (
            <ListenNote key={n} block={block} number={`${number}.${shown.indexOf(block) + 1}`} facts={facts} preview={preview} />
          ))}
          <div className="guide-text">
            <PublicText source={unit.text} />
          </div>
        </div>
      ))}
      <DeeperStrip lines={chapter.deeper} facts={facts} preview={preview} />
      {preview ? chapter.unread.map((line, i) => <Missing key={i} words={`Readers do not see this line of further study: "${line}". Start it with Deadcast, Album, Read or Watch and a colon.`} />) : null}
    </section>
  );
}

/**
 * A guide set like a textbook (HSA-57, user 2026-12-28): the opening with a table of contents, a
 * row of years that stays in view, numbered chapters, recordings in the margin and further study
 * under each chapter. Its look is `.guide-…` in globals.css; the text and its blocks are the guide
 * page's one body (`parseGuide`). With `preview` the admin also sees which block matches nothing.
 */
export async function TextbookGuide({ title, body, preview = false }: { title: string; body: string; preview?: boolean }) {
  const guide = parseGuide(body);
  const facts = await getGuideFacts(guide);
  return (
    <article className={`guide ${bandThemeClass({ slug: "robert-hunter" })}`}>
      <div className="guide-opening">
        <div>
          <h1>{title}</h1>
          <PublicText source={guide.opening} />
          {preview && guide.misplaced > 0 ? <Missing words="Readers do not see a recording or further study placed before the first chapter. Move it below a chapter heading." /> : null}
        </div>
        <nav aria-label="Contents">
          <h2>Contents</h2>
          <ol>
            {guide.chapters.map((chapter, i) => (
              <li key={chapter.id}>
                <a href={`#${chapter.id}`}>
                  <span className="guide-count">{i + 1}</span>
                  <span>{chapter.title}</span>
                  <span>{chapter.years}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      <nav className="guide-run" aria-label="Chapters by year">
        <ol>
          {guide.chapters.map((chapter) => (
            <li key={chapter.id}>
              <a href={`#${chapter.id}`} title={chapter.title}>
                {chapter.years ?? chapter.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="guide-body">
        {guide.chapters.map((chapter, i) => (
          <Chapter key={chapter.id} chapter={chapter} number={i + 1} facts={facts} preview={preview} />
        ))}
      </div>
    </article>
  );
}
