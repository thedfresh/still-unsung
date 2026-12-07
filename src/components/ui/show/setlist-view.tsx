import { runs } from "@/lib/data/setlist";
import { FRAGMENT_OF, HUNTER_SAT_OUT_NOTE, STOPPED_WORD, TALK_MARK, setLabelOf, talkMarkLabel } from "@/lib/data/wording";
import { lineupText, type SetlistItem, type SetlistSet, type ShowSetlist } from "@/lib/shows/setlist";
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

/** A stage talk in its place: a small "talk" mark that links to its entry in the Stage talk section. */
function TalkMark({ number }: { number: number }) {
  return (
    <a
      href={`#talk-${number}`}
      className="inline-block min-h-6 rounded-pill border border-line bg-surface px-2 align-[2px] text-small leading-6 italic text-body hover:border-band-bar focus-visible:border-band-bar"
    >
      <span aria-hidden="true">{TALK_MARK}</span>
      <span className="sr-only">{talkMarkLabel(number)}</span>
    </a>
  );
}

/**
 * One item of the line. A song Hunter sat out (item 153) is muted grey, and a screen reader hears
 * the footnote after it; inside a set he sat out, the set's lineup line says so once.
 */
function Item({ item, last, setSaid }: { item: SetlistItem; last: boolean; setSaid: boolean }) {
  if (item.kind === "talk") {
    return (
      <span className={item.satOut ? "text-muted" : undefined} data-sat-out={item.satOut || undefined}>
        <TalkMark number={item.talkNumber ?? 0} />
        <Separator joins={item.joinsNext} last={last} />
      </span>
    );
  }
  const title = <SongTitle title={item.title} href={item.href} singers={item.singers} fragment={item.fragment || item.aborted} satOut={item.satOut} />;
  const lineColour = item.satOut ? "text-muted" : "text-body";
  // The id lets a song page link to the show at that song (HSA-252).
  return (
    <span id={`segment-${item.id}`} className={item.satOut ? "text-muted" : undefined} data-sat-out={item.satOut || undefined}>
      {item.fragment ? (
        <span className={`${lineColour} italic`}>
          {FRAGMENT_OF} {title}
        </span>
      ) : item.aborted ? (
        <span className={`${lineColour} italic`}>
          {title}, {STOPPED_WORD}
        </span>
      ) : (
        title
      )}
      {item.aside && <span className={`text-small ${lineColour}`}> ({item.aside})</span>}
      {item.satOut && !setSaid && <span className="sr-only"> ({HUNTER_SAT_OUT_NOTE})</span>}
      <Separator joins={item.joinsNext} last={last} />
    </span>
  );
}

/** One run of joined rows, drawn as one piece (the setlist module's `runs`). A comma follows the run. */
function Run({ run, lastRun, setSaid }: { run: SetlistItem[]; lastRun: boolean; setSaid: boolean }) {
  return (
    <li className="inline" data-run={run.length > 1 ? "joined" : undefined}>
      {run.map((item, i) => (
        <Item key={item.id} item={item} last={i === run.length - 1 && lastRun} setSaid={setSaid} />
      ))}
    </li>
  );
}

/** One set as a row: its label in a left column (above the songs on a phone), with its band, lineup and incomplete line under it. */
function SetRow({ set, only }: { set: SetlistSet; only: boolean }) {
  // The only set of a show, with no label of its own, shows no label: the "Setlist" heading says it (HSA-413).
  const bare = only && !set.label;
  return (
    <section
      aria-labelledby={`set-${set.id}`}
      className={`grid grid-cols-1 gap-1 border-t border-line py-3.5 first:border-t-0 first:pt-1 sm:gap-5 sm:py-4.5 ${bare ? "" : "sm:grid-cols-[5.5rem_minmax(0,1fr)]"}`}
    >
      <div className={bare && !set.band && set.lineup.length === 0 && !set.incomplete ? "sr-only" : undefined}>
        {/* A label, not a heading: the "Setlist" heading is the one heading level here (HSA-413). */}
        <p id={`set-${set.id}`} className={`font-display text-lead font-normal italic text-band-ink${bare ? " sr-only" : ""}`}>
          {setLabelOf(set.label)}
        </p>
        {set.band && <p className="text-small text-body">{set.band}</p>}
        {set.lineup.length > 0 && <p className="text-small text-body">Lineup for this set: {set.lineup.map(lineupText).join("; ")}</p>}
        {set.incomplete && <p className="text-small italic text-body">{set.incomplete}</p>}
      </div>
      {set.items.length > 0 ? (
        <ol role="list" className="text-setlist-phone text-ink sm:text-setlist">
          {runs(set.items).map((run, i, all) => (
            <Run key={run[0].id} run={run} lastRun={i === all.length - 1} setSaid={set.absenceSaid} />
          ))}
        </ol>
      ) : (
        <p className="text-setlist-phone italic text-body sm:text-setlist">No songs are known for this set.</p>
      )}
    </section>
  );
}

/**
 * The sets of a show (round 3), the hero of the Compact view: each set is a row, its songs one
 * running line, comma-separated, with ">" for a segue. No song numbers (HSA-325) and no footnote
 * numbers (HSA-382): who sang is the title's colour and the Performance notes; every other note
 * of a song is in the Complete view. Plain server HTML.
 */
export function SetlistView({ setlist }: { setlist: ShowSetlist }) {
  if (setlist.sets.length === 0) return <p className="text-body italic">No setlist is known.</p>;
  return (
    <div className="flex flex-col">
      {setlist.sets.map((set) => (
        <SetRow key={set.id} set={set} only={setlist.sets.length === 1} />
      ))}
    </div>
  );
}
