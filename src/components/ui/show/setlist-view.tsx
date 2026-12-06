import { runs } from "@/lib/data/setlist";
import { FRAGMENT_OF, STOPPED_WORD, TALK_MARK, setLabelOf, talkMarkLabel } from "@/lib/data/wording";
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

function Item({ item, last }: { item: SetlistItem; last: boolean }) {
  if (item.kind === "talk") {
    return (
      <span>
        <TalkMark number={item.talkNumber ?? 0} />
        <Separator joins={item.joinsNext} last={last} />
      </span>
    );
  }
  const title = <SongTitle title={item.title} href={item.href} singers={item.singers} fragment={item.fragment || item.aborted} />;
  // The id lets a song page link to the show at that song (HSA-252).
  return (
    <span id={`segment-${item.id}`}>
      {item.fragment ? (
        <span className="text-body italic">
          {FRAGMENT_OF} {title}
        </span>
      ) : item.aborted ? (
        <span className="text-body italic">
          {title}, {STOPPED_WORD}
        </span>
      ) : (
        title
      )}
      {item.aside && <span className="text-small text-body"> ({item.aside})</span>}
      <Separator joins={item.joinsNext} last={last} />
    </span>
  );
}

/** One run of joined rows, drawn as one piece (the setlist module's `runs`). A comma follows the run. */
function Run({ run, lastRun }: { run: SetlistItem[]; lastRun: boolean }) {
  return (
    <li className="inline" data-run={run.length > 1 ? "joined" : undefined}>
      {run.map((item, i) => (
        <Item key={item.id} item={item} last={i === run.length - 1 && lastRun} />
      ))}
    </li>
  );
}

/** One set as a row: its label in a left column (above the songs on a phone), with its band, lineup and incomplete line under it. */
function SetRow({ set }: { set: SetlistSet }) {
  return (
    <section
      aria-labelledby={`set-${set.id}`}
      className="grid grid-cols-1 gap-1 border-t border-line py-3.5 first:border-t-0 first:pt-1 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-5 sm:py-4.5"
    >
      <div>
        <h3 id={`set-${set.id}`} className="font-display text-lead font-normal italic text-band-ink">
          {setLabelOf(set.label)}
        </h3>
        {set.band && <p className="text-small text-body">{set.band}</p>}
        {set.lineup.length > 0 && <p className="text-small text-body">Lineup for this set: {set.lineup.map(lineupText).join("; ")}</p>}
        {set.incomplete && <p className="text-small italic text-body">{set.incomplete}</p>}
      </div>
      {set.items.length > 0 ? (
        <ol role="list" className="text-setlist-phone text-ink sm:text-setlist">
          {runs(set.items).map((run, i, all) => (
            <Run key={run[0].id} run={run} lastRun={i === all.length - 1} />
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
        <SetRow key={set.id} set={set} />
      ))}
    </div>
  );
}
