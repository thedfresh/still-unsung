import type { CSSProperties } from "react";
import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { ServiceLinks } from "@/components/ui/service-icon";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { getGuideFacts, type GuideFacts } from "@/lib/data/public/guide-blocks";
import type { AlbumListening } from "@/lib/data/sources/listening";
import { NOT_STREAMING, OUTSIDE_LINK_NOTE, capitalize, dateMarkWords, dateWithTime, placeLineText, publicDateMark, recordingTypeName } from "@/lib/data/wording";
import { albumTitleOf, parseGuide, type DeeperKind, type DeeperLine, type GuideChapter, type ListenBlock } from "@/lib/guide-pages/blocks";
import { OUTSIDE_LINK } from "@/lib/outside-link";
import { publicHref } from "@/lib/record-links";
import { ARCHIVE_LINK_SYSTEM, YOUTUBE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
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

/** One recording in the margin, a card like a show's: its date, place and type in the band's colour, then why to play it, the link to the archive and more to hear. */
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
      <header>
        <p className="guide-number">Recording {number}</p>
        <h3>
          {href ? <Link href={href}>{title}</Link> : title}
          {block.show?.text ? null : <UncertainMark doubt={dateMarkWords(date.doubt, show)} />}
        </h3>
        <p className="guide-place">{[place, show.band?.name].filter(Boolean).join(" · ")}</p>
        {type ? <p className="guide-place">{capitalize(recordingTypeName(type))}</p> : null}
      </header>
      <div className="guide-why">
        {block.why ? <PublicText source={block.why} /> : null}
        <a className="guide-listen" href={`https://archive.org/details/${encodeURIComponent(item)}`} {...OUTSIDE_LINK}>
          <span>
            Listen <span className="sr-only">to {title} </span>on the {ARCHIVE_LINK_SYSTEM}
            <Out />
          </span>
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

/** An album in three cells, so the titles, years and links of a list line up. Someone else's upload shows as YouTube's icon, like a service's (user, 2026-12-29). */
function AlbumLine({ album }: { album: AlbumListening }) {
  const href = publicHref("Source", album.slug);
  const links = album.unofficial ? [{ service: YOUTUBE_LINK_SYSTEM, url: album.unofficial } as const] : album.links;
  return (
    <li>
      <i>{href ? <Link href={href}>{album.title}</Link> : album.title}</i>
      <small>{album.year}</small>
      {links.length > 0 ? (
        <span className="guide-services">
          <ServiceLinks title={album.title} links={links} />
        </span>
      ) : (
        <small>{NOT_STREAMING}</small>
      )}
    </li>
  );
}

/** From this many albums, each one matched, the list has two columns where the box is wide enough. */
const TWO_COLUMNS_FROM = 4;

/** The groups of a Go deeper box, in order. */
const GROUPS: readonly { title: (kinds: ReadonlySet<DeeperKind>) => string; kinds: readonly DeeperKind[] }[] = [
  { title: () => "Deadcast", kinds: ["deadcast"] },
  { title: () => "Albums", kinds: ["album"] },
  { title: (kinds) => (kinds.has("read") ? (kinds.has("watch") ? "Read and watch" : "Read") : "Watch"), kinds: ["read", "watch"] },
];

function DeeperBox({ lines, facts, preview }: { lines: readonly DeeperLine[]; facts: GuideFacts; preview: boolean }) {
  if (lines.length === 0) return null;
  return (
    <aside className="guide-deeper" aria-label="Go deeper">
      {GROUPS.map((group) => {
        const mine = lines.filter((line) => group.kinds.includes(line.kind));
        if (mine.length === 0) return null;
        const title = group.title(new Set(mine.map((line) => line.kind)));
        const twoColumns = group.kinds[0] === "album" && mine.length >= TWO_COLUMNS_FROM && mine.every((line) => facts.albums.has(albumTitleOf(line)?.toLowerCase() ?? ""));
        return (
          <section key={title} data-deeper={group.kinds[0]}>
            <h3>{title}</h3>
            <ul data-two={twoColumns ? "" : undefined} style={twoColumns ? ({ "--rows": Math.ceil(mine.length / 2) } as CSSProperties) : undefined}>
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
      <DeeperBox lines={chapter.deeper} facts={facts} preview={preview} />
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
      {/* Each part sits in the page column, so its text starts at every page's left edge (HSA-670). */}
      <div className={PAGE_COLUMN}>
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
      </div>
      <nav className="guide-run" aria-label="Chapters by year">
        <div className={PAGE_COLUMN}>
          <ol>
            {guide.chapters.map((chapter) => (
              <li key={chapter.id}>
                <a href={`#${chapter.id}`} title={chapter.title}>
                  {chapter.years ?? chapter.title}
                </a>
              </li>
            ))}
          </ol>
        </div>
      </nav>
      <div className={PAGE_COLUMN}>
        <div className="guide-body">
          {guide.chapters.map((chapter, i) => (
            <Chapter key={chapter.id} chapter={chapter} number={i + 1} facts={facts} preview={preview} />
          ))}
        </div>
      </div>
    </article>
  );
}
