import { runs } from "@/lib/data/setlist";
import { satOutNote, SONG_NOTES_TITLE, TAPE_CUT_MARK, TAPE_CUT_MEANING, emptySetWords, noteMarkLabel, setLabelOf } from "@/lib/data/wording";
import { lineupText, type SetlistSet, type ShowSetlist } from "@/lib/shows/setlist";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { noteParts, type LineEntry, type LineNote, type LineTitle } from "@/lib/shows/setlist-line";
import { TITLE_LINK } from "@/components/ui/styles";
import { PublicText } from "@/components/ui/public-text";
import { SectionHeading } from "@/components/ui/section-heading";
import { SetlistKey } from "./setlist-key";
import { SongTitle, cardSongTitle } from "./song-title";

/**
 * Where the setlist is drawn: the show page's Complete view, or a show card of a list (HSA-585).
 * A card draws the same line and notes, smaller, with its "//" in gold, and with no page anchors:
 * a list holds many shows.
 */
export type SetlistLook = "page" | "card";

/** What follows an item: a segue mark, or a comma, or nothing after the last item. */
function Separator({ joins, last, look }: { joins: boolean; last: boolean; look: SetlistLook }) {
  if (last) return null;
  return joins ? (
    <>
      {" "}
      <span aria-hidden="true" className={look === "card" ? "card-segue" : "px-0.5 font-semibold text-gold-darker"}>
        &gt;
      </span>
      <span className="sr-only"> runs into </span>{" "}
    </>
  ) : (
    <>, </>
  );
}

/**
 * The note numbers of a piece, raised after its title; a screen reader hears "(note 1)". A plain
 * function, not a component, as are the tape cut and a card's titles: a list of cards draws
 * thousands, and each component costs the server's render time (HSA-622).
 */
function marksOf(marks: number[], look: SetlistLook, key?: string): ReactNode {
  if (marks.length === 0) return null;
  // A card's marks are flat (HSA-630): the number and its words, with no element around the pair.
  if (look === "card")
    return (
      <sup key={key}>
        {marks.flatMap((mark, i) => [
          <span key={`n${mark}`} aria-hidden="true">
            {i > 0 ? `,${mark}` : `${mark}`}
          </span>,
          <span key={`w${mark}`} className="sr-only">{` (${noteMarkLabel(mark)})`}</span>,
        ])}
      </sup>
    );
  return (
    <sup key={key} className="ms-0.5 text-small font-bold text-gold-darker">
      {marks.map((mark, i) => (
        <span key={mark}>
          <span aria-hidden="true">{i > 0 ? `,${mark}` : mark}</span>
          <span className="sr-only"> ({noteMarkLabel(mark)})</span>
        </span>
      ))}
    </sup>
  );
}

/** One title of a piece, in its style. The tune and a doubt are numbered notes (HSA-569); the key explains the styles (HSA-638). */
function Title({ title }: { title: LineTitle }) {
  return <SongTitle {...title} plain />;
}

/** The quiet "//" mark where the recording is cut, so songs may be missing (HSA-569); gold on a card (HSA-585). A screen reader hears what it means. */
function tapeCutOf(at: "before" | "after", look: SetlistLook, key?: string): ReactNode {
  return (
    <span key={key} data-tape-cut className={look === "card" ? undefined : "whitespace-nowrap font-semibold text-muted"} title={TAPE_CUT_MEANING}>
      {at === "after" && " "}
      <span aria-hidden="true">{TAPE_CUT_MARK}</span>
      <span className="sr-only">({TAPE_CUT_MEANING})</span>
      {at === "before" && " "}
    </span>
  );
}

/**
 * One piece of the line: one title, or two for a standard medley ("Peggy-O / Dire Wolf"), then
 * its note numbers. A song
 * Hunter sat out (item 153) is muted grey, and a screen reader hears the footnote after it;
 * inside a set he sat out, the set's lineup line says so once.
 */
function Entry({ entry, last, setSaid, look }: { entry: LineEntry; last: boolean; setSaid: boolean; look: SetlistLook }) {
  const body = (
    <>
      {entry.cutBefore && tapeCutOf("before", look)}
      {entry.titles.map((title, i) => (
        <Fragment key={title.id}>
          {i > 0 && " / "}
          <Title title={title} />
        </Fragment>
      ))}
      {marksOf(entry.marks, look)}
      {entry.satOut && !setSaid && <span className="sr-only"> ({satOutNote(entry.probably)})</span>}
      {entry.cutAfter && tapeCutOf("after", look)}
      <Separator joins={entry.joinsNext} last={last} look={look} />
    </>
  );
  return (
    <span id={look === "page" ? `segment-${entry.id}` : undefined} className={entry.satOut ? "text-muted" : undefined} data-sat-out={entry.satOut || undefined}>
      {body}
    </span>
  );
}

/**
 * A card's piece as a flat list (HSA-600): the same elements and words as `Entry`, with no
 * fragment around the piece or its titles. Fragments draw nothing in the HTML, but React's copy
 * of the page holds each one, nested twice per title: about three times the link it wraps, for
 * every song of a year page. Only elements carry keys; the commas and spaces are plain strings.
 */
function cardEntry(entry: LineEntry, last: boolean, setSaid: boolean): ReactNode[] {
  const nodes: ReactNode[] = [];
  if (entry.cutBefore) nodes.push(tapeCutOf("before", "card", `c${entry.id}`));
  entry.titles.forEach((title, i) => {
    if (i > 0) nodes.push(" / ");
    nodes.push(cardSongTitle(title, `t${title.id}`));
  });
  if (entry.marks.length > 0) nodes.push(marksOf(entry.marks, "card", `m${entry.id}`));
  if (entry.satOut && !setSaid) nodes.push(<span key={`o${entry.id}`} className="sr-only">{` (${satOutNote(entry.probably)})`}</span>);
  if (entry.cutAfter) nodes.push(tapeCutOf("after", "card", `a${entry.id}`));
  if (!last) {
    if (entry.joinsNext) {
      nodes.push(
        " ",
        <span key={`j${entry.id}`} aria-hidden="true" className="card-segue">
          &gt;
        </span>,
        <span key={`r${entry.id}`} className="sr-only">
          {" runs into "}
        </span>,
        " ",
      );
    } else nodes.push(", ");
  }
  // A piece Hunter sat out keeps its wrapper: the line mutes it (`[data-sat-out]`).
  return entry.satOut
    ? [
        <span key={`e${entry.id}`} data-sat-out>
          {joinedWords(nodes)}
        </span>,
      ]
    : nodes;
}

/**
 * The nodes with each stretch of words next to words as one string (HSA-630): React writes a
 * marker (`<!-- -->`) between two strings side by side, so a line of plain titles and commas
 * would carry one per comma.
 */
function joinedWords(nodes: readonly ReactNode[]): ReactNode[] {
  const out: ReactNode[] = [];
  for (const node of nodes) {
    const last = out.length - 1;
    if (typeof node === "string" && typeof out[last] === "string") out[last] = `${out[last]}${node}`;
    else out.push(node);
  }
  return out;
}

/** One run of joined pieces, drawn as one piece (the setlist module's `runs`). A comma follows the run. */
function Run({ run, lastRun, setSaid, look }: { run: LineEntry[]; lastRun: boolean; setSaid: boolean; look: SetlistLook }) {
  return (
    <li className="inline" data-run={run.length > 1 ? "joined" : undefined}>
      {run.map((entry, i) => (
        <Entry key={entry.id} entry={entry} last={i === run.length - 1 && lastRun} setSaid={setSaid} look={look} />
      ))}
    </li>
  );
}

/** The set's facts, for its one quiet line (HSA-569): its band, its own lineup, and why its setlist is incomplete. */
function setFacts(set: SetlistSet): string[] {
  const lineup = set.lineup.length > 0 ? `Lineup for this set: ${set.lineup.map(lineupText).join("; ")}` : null;
  return [lineup, set.incomplete].filter((fact): fact is string => Boolean(fact));
}

/**
 * A card's set line (HSA-585): one paragraph that styles its own links, marks and segues
 * (`card-set`, HSA-600), each title a plain link and its words. The set's name ends with a colon
 * and names a set's own band: "Set 2 (Comfort):". A plain function, not a component (HSA-622): a
 * list draws one per set, and each component costs the server's render time.
 */
export function cardSetLine(set: SetlistSet): ReactNode {
  const name = set.band ? `${set.label ? `${setLabelOf(set.label)} ` : ""}(${set.band})` : setLabelOf(set.label);
  const nodes: ReactNode[] = [set.band || set.label ? <b key="name">{`${name}:`}</b> : <span key="name" className="sr-only">{name}</span>, " "];
  if (set.line.length === 0) nodes.push(<i key="none">{emptySetWords(set.satOut)}</i>);
  else set.line.forEach((entry, i) => nodes.push(...cardEntry(entry, i === set.line.length - 1, set.absenceSaid)));
  return (
    <p key={set.id} className="card-set" data-set-line="">
      {joinedWords(nodes)}
    </p>
  );
}

/**
 * The run-on line of one set, led by the set's name in bold (direction C, HSA-570). A plain set,
 * and the only set of a show, show no label on screen; a screen reader still hears "Set" (HSA-554).
 * A card draws its set with `cardSetLine`.
 */
function SetLine({ set }: { set: SetlistSet }) {
  return (
    <div className="text-setlist-phone text-ink sm:text-setlist">
      {/* A label, not a heading element: the "Setlist" heading is the one heading level here (HSA-413). */}
      <span id={`set-${set.id}`} className={set.label ? "me-1.5 font-semibold" : "sr-only"}>
        {setLabelOf(set.label)}
      </span>{" "}
      {set.line.length > 0 ? (
        <ol role="list" className="inline">
          {runs(set.line).map((run, i, all) => (
            <Run key={run[0].id} run={run} lastRun={i === all.length - 1} setSaid={set.absenceSaid} look="page" />
          ))}
        </ol>
      ) : (
        <span className="italic text-body">{emptySetWords(set.satOut)}</span>
      )}
    </div>
  );
}

/**
 * One set (HSA-569): the band that played it, above, when it is not the show's (HSA-575); its one
 * run-on line of titles (`SetLine`); then one quiet line of the set's facts, and the set's own
 * notes (HSA-582).
 */
function SetRow({ set }: { set: SetlistSet }) {
  const facts = setFacts(set);
  return (
    <section aria-labelledby={`set-${set.id}`} className="flex flex-col gap-0.5 pb-4 last:pb-0">
      {/* Who played this set, above it, when it is not the show's band (a Hunter set and a Comfort set). */}
      {set.band && (
        <p data-set-band className="font-semibold text-ink">
          {set.band}
        </p>
      )}
      <SetLine set={set} />
      {facts.length > 0 && (
        <p data-set-facts className="text-small text-body">
          {facts.join(" · ")}
        </p>
      )}
      {/* The set's own notes, under it ("Set 2 does not circulate"), not in About this show (HSA-582). */}
      {set.notes.map((note) => (
        <div key={note.id} data-set-note className="text-small text-body">
          <PublicText source={note.body} />
        </div>
      ))}
    </section>
  );
}

/**
 * A card's plain note (HSA-630): its words and links, then its full stop, as one flat list. The
 * full stop joins the words before it, so the HTML has no marker between two pieces of text. A
 * card's note link is a plain `<a>`, as its titles are (HSA-590), styled by the notes block (HSA-600).
 */
function cardNoteParts(note: LineNote): ReactNode[] {
  const parts: ReactNode[] = noteParts(note).map((part, at) =>
    typeof part === "string" ? (
      part
    ) : (
      <a key={at} href={part.href}>
        {part.title}
      </a>
    ),
  );
  const last = parts.at(-1);
  if (typeof last === "string") parts[parts.length - 1] = `${last}.`;
  else parts.push(".");
  return parts;
}

/** One numbered note: a song's own note is Markdown; a plain note links the works it names (HSA-574). */
function NoteText({ note, look = "page" }: { note: LineNote; look?: SetlistLook }) {
  if (note.markdown) {
    return (
      <div className="min-w-0">
        <PublicText source={note.text} />
      </div>
    );
  }
  if (look === "card") return <span>{cardNoteParts(note)}</span>;
  return (
    <span>
      {noteParts(note).map((part, at) =>
        typeof part === "string" ? (
          part
        ) : (
          <Link key={at} href={part.href} className={TITLE_LINK}>
            {part.title}
          </Link>
        ),
      )}
      .
    </span>
  );
}

/**
 * The numbered notes of the line: one note, one number, in the whole show (HSA-491). The show
 * page gives each an anchor; a card, one of many shows on its page, gives none (HSA-585).
 */
export function NoteList({ notes, look = "page" }: { notes: LineNote[]; look?: SetlistLook }) {
  if (notes.length === 0) return null;
  const card = look === "card";
  return (
    // A card's notes take their style from the card's notes block (`card-notes`, HSA-600).
    // A card's list needs no mark: its notes block (`data-card-notes`) names it (HSA-630).
    <ol role="list" className={card ? undefined : "flex flex-col gap-1.5 text-body"} data-setlist-notes={card ? undefined : true}>
      {notes.map((note, i) => (
        <li key={i} id={card ? undefined : `setlist-note-${i + 1}`} className={card ? undefined : "grid grid-cols-[1.5rem_1fr]"}>
          <span className={card ? undefined : "pt-px font-bold text-gold-darker text-small"}>{i + 1}</span>
          <NoteText note={note} look={look} />
        </li>
      ))}
    </ol>
  );
}

/** The numbered notes under the sets, with their heading. */
function LineNotes({ notes, allReleased }: { notes: LineNote[]; allReleased: LineNote | null }) {
  if (notes.length === 0 && !allReleased) return null;
  return (
    <section aria-labelledby="song-notes" className="mt-7">
      <SectionHeading id="song-notes" look="band">
        {SONG_NOTES_TITLE}
      </SectionHeading>
      {/* A show released in full: one note with no number, before the numbered notes. */}
      {allReleased && (
        <p data-all-released className={notes.length > 0 ? "mb-1.5 text-body" : "text-body"}>
          <NoteText note={allReleased} />
        </p>
      )}
      <NoteList notes={notes} />
    </section>
  );
}

/**
 * The sets of a show, the hero of the Complete view (HSA-569): each set is its heading and one
 * run-on line of titles, comma-separated, with ">" for a segue, and "//" where songs may
 * be missing. No song numbers (HSA-325) and no metadata (counts, writer or cover credits) on the
 * line. The key under the sets explains the styles they use (HSA-638). Fragments, stopped songs, the
 * tune, a doubt, a song's guests and its own notes are the song notes under it, numbered in the
 * whole show (HSA-491); who sang is the title's colour and the Performance notes. Server HTML.
 */
export function SetlistView({ setlist }: { setlist: ShowSetlist }) {
  if (setlist.sets.length === 0) return <p className="text-body italic">No setlist is known.</p>;
  return (
    <div className="flex flex-col">
      {setlist.sets.map((set) => (
        <SetRow key={set.id} set={set} />
      ))}
      <SetlistKey sets={setlist.sets} className="mt-4" />
      <LineNotes notes={setlist.notes} allReleased={setlist.allReleased} />
    </div>
  );
}
