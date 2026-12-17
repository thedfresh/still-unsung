import { runs } from "@/lib/data/setlist";
import { HUNTER_SAT_OUT_NOTE, TAPE_CUT_MARK, TAPE_CUT_MEANING, noteMarkLabel, setLabelOf } from "@/lib/data/wording";
import { lineupText, type SetlistSet, type ShowSetlist } from "@/lib/shows/setlist";
import type { LineEntry, LineNote, LineTitle } from "@/lib/shows/setlist-line";
import { PublicText } from "@/components/ui/public-text";
import { SongTitle } from "./song-title";

/** What follows an item: a segue mark, or a comma, or nothing after the last item. */
function Separator({ joins, last }: { joins: boolean; last: boolean }) {
  if (last) return null;
  return joins ? (
    <>
      {" "}
      <span aria-hidden="true" className="px-0.5 font-medium text-muted">
        &gt;
      </span>
      <span className="sr-only"> runs into </span>{" "}
    </>
  ) : (
    <>, </>
  );
}

/** The note numbers of a piece, raised after its title; a screen reader hears "(note 1)". */
function Marks({ marks }: { marks: number[] }) {
  if (marks.length === 0) return null;
  return (
    <sup className="ms-0.5 text-small font-medium text-muted">
      {marks.map((mark, i) => (
        <span key={mark}>
          <span aria-hidden="true">{i > 0 ? `,${mark}` : mark}</span>
          <span className="sr-only"> ({noteMarkLabel(mark)})</span>
        </span>
      ))}
    </sup>
  );
}

/** One title of a piece. The line holds titles only: the tune and a doubt are numbered notes (HSA-569). */
function Title({ title }: { title: LineTitle }) {
  return <SongTitle title={title.title} href={title.href} singers={title.singers} satOut={title.satOut} />;
}

/** The quiet "[tape cut]" mark where the recording is cut, so songs may be missing (HSA-569). A screen reader hears what it means. */
function TapeCut({ at }: { at: "before" | "after" }) {
  return (
    <span data-tape-cut className="whitespace-nowrap text-small italic text-muted" title={TAPE_CUT_MEANING}>
      {at === "after" && " "}
      <span aria-hidden="true">[{TAPE_CUT_MARK}]</span>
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
function Entry({ entry, last, setSaid }: { entry: LineEntry; last: boolean; setSaid: boolean }) {
  return (
    <span id={`segment-${entry.id}`} className={entry.satOut ? "text-muted" : undefined} data-sat-out={entry.satOut || undefined}>
      {entry.cutBefore && <TapeCut at="before" />}
      {entry.titles.map((title, i) => (
        <span key={title.id}>
          {i > 0 && " / "}
          <Title title={title} />
        </span>
      ))}
      <Marks marks={entry.marks} />
      {entry.satOut && !setSaid && <span className="sr-only"> ({HUNTER_SAT_OUT_NOTE})</span>}
      {entry.cutAfter && <TapeCut at="after" />}
      <Separator joins={entry.joinsNext} last={last} />
    </span>
  );
}

/** One run of joined pieces, drawn as one piece (the setlist module's `runs`). A comma follows the run. */
function Run({ run, lastRun, setSaid }: { run: LineEntry[]; lastRun: boolean; setSaid: boolean }) {
  return (
    <li className="inline" data-run={run.length > 1 ? "joined" : undefined}>
      {run.map((entry, i) => (
        <Entry key={entry.id} entry={entry} last={i === run.length - 1 && lastRun} setSaid={setSaid} />
      ))}
    </li>
  );
}

/** The set's facts, for its one quiet line (HSA-569): its band, its own lineup, and why its setlist is incomplete. */
function setFacts(set: SetlistSet): string[] {
  const lineup = set.lineup.length > 0 ? `Lineup for this set: ${set.lineup.map(lineupText).join("; ")}` : null;
  return [set.band, lineup, set.incomplete].filter((fact): fact is string => Boolean(fact));
}

/**
 * One set (HSA-569): its label as the set's heading, its one run-on line of titles, then one quiet
 * line of the set's facts. The heading and the line stack at every width.
 */
function SetRow({ set }: { set: SetlistSet }) {
  // A plain set, and the only set of a show, show no label on screen: the "Setlist" heading says it
  // (HSA-413). A screen reader still hears "Set" (HSA-554).
  const plain = !set.label;
  const facts = setFacts(set);
  return (
    <section aria-labelledby={`set-${set.id}`} className="flex flex-col gap-1 border-t border-line py-3.5 first:border-t-0 first:pt-1 sm:py-4">
      {/* A label, not a heading element: the "Setlist" heading is the one heading level here (HSA-413). */}
      <p id={`set-${set.id}`} className={`font-display text-lead font-normal italic text-band-ink${plain ? " sr-only" : ""}`}>
        {setLabelOf(set.label)}
      </p>
      {set.line.length > 0 ? (
        <ol role="list" className="text-setlist-phone text-ink sm:text-setlist">
          {runs(set.line).map((run, i, all) => (
            <Run key={run[0].id} run={run} lastRun={i === all.length - 1} setSaid={set.absenceSaid} />
          ))}
        </ol>
      ) : (
        <p className="text-setlist-phone italic text-body sm:text-setlist">No songs are known for this set.</p>
      )}
      {facts.length > 0 && (
        <p data-set-facts className="text-small text-body">
          {facts.join(" · ")}
        </p>
      )}
    </section>
  );
}

/** The numbered notes of the line, under the sets: one note, one number, in the whole show (HSA-491). A song's own note is Markdown. */
function LineNotes({ notes }: { notes: LineNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ol role="list" aria-label="Notes to the setlist" className="mt-2 flex flex-col gap-0.5 border-t border-line pt-3 text-small text-body" data-setlist-notes>
      {notes.map((note, i) => (
        <li key={i} id={`setlist-note-${i + 1}`} className="flex gap-1">
          <span className="inline-block min-w-5 shrink-0 font-medium text-muted">{i + 1}</span>
          {note.markdown ? (
            <div className="min-w-0">
              <PublicText source={note.text} />
            </div>
          ) : (
            <span>{note.text}.</span>
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * The sets of a show, the hero of the Complete view (HSA-569): each set is its heading and one
 * run-on line of titles, comma-separated, with ">" for a segue, and "[tape cut]" where songs may
 * be missing. No song numbers (HSA-325) and no metadata (counts, writer or cover credits) on the
 * line. Fragments, partials, stopped songs, the tune, a doubt, a song's guests and its own notes
 * are the song notes directly under the sets, numbered in the whole show (HSA-491); who sang is
 * the title's colour and the Performance notes. Server HTML.
 */
export function SetlistView({ setlist }: { setlist: ShowSetlist }) {
  if (setlist.sets.length === 0) return <p className="text-body italic">No setlist is known.</p>;
  return (
    <div className="flex flex-col">
      {setlist.sets.map((set) => (
        <SetRow key={set.id} set={set} />
      ))}
      <LineNotes notes={setlist.notes} />
    </div>
  );
}
