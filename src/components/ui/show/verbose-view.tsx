import type { DataRow } from "@/components/ui/data-table";
import { sortTableRows, type SortColumns } from "@/components/ui/list/sort-rows";
import { SortScope, SortTable, type SortColumn, type SortRow } from "@/components/ui/list/sort-table";
import { PublicText } from "@/components/ui/public-text";
import { SetNotes } from "@/components/ui/record-notes";
import { SMALL_LABEL } from "@/components/ui/styles";
import { FRAGMENT_OF, SEGMENT_COLUMNS, SETLIST_COUNT_NOTE, SHOW_SECTION_TITLES, emptySetWords, quotedWords, setLabelOf } from "@/lib/data/wording";
import type { PublicShow, PublicShowEvidence } from "@/lib/data/public/show-types";
import type { DetailLine, DetailsRow, DetailsSet } from "@/lib/shows/details";
import { splitJournalNotes } from "@/lib/shows/journal-notes";
import type { RecordingSources } from "@/lib/shows/sources";
import { sourcesLine } from "@/lib/shows/sources-line";
import { whoPlayed } from "@/lib/shows/who-played";
import { ReadingView } from "./reading-view";
import { WrittenAbout } from "@/components/ui/record/written-about";
import { SourcesLine } from "./show-foot";
import { Lineup, Recordings } from "./show-sections";
import { Journal } from "./complete-sections";
import { ShowNotes } from "./show-view-sections";
import { SongTitle } from "./song-title";
import { SourceMarks } from "./source-marks";

/**
 * The Verbose view's segment table (round 3, HSA-384): every segment of every set in order, one
 * full-width `DataTable` per set. The columns: the song number; what (the title, in the singer
 * colour when someone other than Hunter sang, a fragment's words, a talk's words); who and what
 * (vocals, guests, versions, portions, references); the gap from the counting module; the notes.
 * Under 640 px each row is one block. The Sources view draws the same table with its footnote
 * marks. The rows come from `src/lib/shows/details.ts`. Every column sorts in the browser, all sets
 * by one sort (`SortScope`, HSA-557); the first view is the order played.
 */

/** The columns: every one sorts (HSA-557). "No." sorts by the order played, so its rows with no number keep their place. */
const COLUMNS: SortColumn[] = [
  { key: "number", label: SEGMENT_COLUMNS.number, align: "end", className: "whitespace-nowrap tabular-nums sm:w-12", firstDir: "asc" },
  { key: "what", label: SEGMENT_COLUMNS.what, className: "sm:w-[28%]", firstDir: "asc" },
  { key: "who", label: SEGMENT_COLUMNS.who, firstDir: "asc" },
  { key: "gap", label: SEGMENT_COLUMNS.gap, className: "sm:w-44", firstDir: "desc" },
  { key: "notes", label: SEGMENT_COLUMNS.notes, className: "sm:w-[22%]", firstDir: "asc" },
];

/** A set's own order: the order played. */
const DEFAULTS = { sort: "number", dir: "asc" } as const;

function Lines({ lines }: { lines: DetailLine[] }) {
  if (lines.length === 0) return null;
  return (
    <dl className="flex flex-col gap-0.5">
      {lines.map((line) => (
        <div key={line.label} className="flex flex-wrap gap-x-2">
          <dt className="font-semibold">{line.label}:</dt>
          <dd className="min-w-0 break-words">
            {line.label === "Words as heard" ? <span className="whitespace-pre-line">{line.items[0]}</span> : line.items.join("; ")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Who and what: the row's facts ("Sung by …", "With …"), then its labelled lines. */
function WhoAndWhat({ row }: { row: DetailsRow }) {
  if (row.facts.length === 0 && row.lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-0.5">
      {row.facts.length > 0 && <p>{row.facts.join(" ")}</p>}
      <Lines lines={row.lines} />
    </div>
  );
}

function Notes({ row }: { row: DetailsRow }) {
  if (row.notes.length === 0) return null;
  return row.notes.map((note) => <PublicText key={note.id} source={note.body} />);
}

function Segue({ row }: { row: DetailsRow }) {
  if (!row.joinsNext) return null;
  return (
    <>
      {" "}
      <span aria-hidden="true">&gt;</span>
      <span className="sr-only"> (runs into the next segment)</span>
    </>
  );
}

/** What a talk row holds: its heading, then the words as heard (in quotes) or the summary, in the sans. */
function TalkWhat({ row }: { row: DetailsRow }) {
  return (
    <div>
      <span className={`block ${SMALL_LABEL}`}>
        {row.title}
        <SourceMarks notes={row.sourceNotes} />
      </span>
      {row.text ? (
        <div className={`${row.satOut ? "text-muted" : "text-ink"} ${row.isWords ? "whitespace-pre-line" : ""}`.trim()}>
          <PublicText source={row.isWords ? quotedWords(row.text) : row.text} />
        </div>
      ) : (
        <p className="italic">No summary yet.</p>
      )}
      <Segue row={row} />
    </div>
  );
}

/** What a song row holds: its title (a link when the song has a page), with what follows it. */
function SongWhat({ row }: { row: DetailsRow }) {
  const title = <SongTitle title={row.title} doubt={row.doubt} href={row.href} singers={row.singers} fragment={row.fragment} satOut={row.satOut} />;
  return (
    <div className="text-base">
      {row.fragment ? (
        <span className="italic">
          {FRAGMENT_OF} {title}
        </span>
      ) : (
        title
      )}
      {row.continued && <span className="text-small"> (continued)</span>}
      {row.aside && <span className="text-small"> ({row.aside})</span>}
      <SourceMarks notes={row.sourceNotes} />
      <Segue row={row} />
    </div>
  );
}

/** The rows of one set's table, in the order played, with what each column sorts by (`sortValues`). */
export function setRows(rows: readonly DetailsRow[]): SortRow[] {
  const columns: SortColumns<DetailsRow> = {
    number: (_row, i) => i,
    what: (row) => row.title,
    who: (row) => [...row.facts, ...row.lines.map((line) => `${line.label}: ${line.items.join("; ")}`)].join(" "),
    gap: (row) => row.gapShows,
    notes: (row) => row.notes.map((note) => note.body).join(" "),
  };
  return sortTableRows(rows, columns, tableRow);
}

function tableRow(row: DetailsRow): DataRow {
  return {
    key: String(row.id),
    // The id lets a song page link to the show at that segment (HSA-252); every row has one.
    id: `segment-${row.id}`,
    cells: {
      number: row.number !== null ? `${row.number}.` : null,
      what: row.kind === "talk" ? <TalkWhat row={row} /> : <SongWhat row={row} />,
      who: <WhoAndWhat row={row} />,
      gap: row.gap,
      notes: <Notes row={row} />,
    },
    detail: row.piece ? <ReadingView id={row.id} piece={row.piece} /> : undefined,
    // A song Hunter sat out, or a row of a set he sat out, is grey (item 153).
    muted: row.satOut,
  };
}

function SetTable({ set }: { set: DetailsSet }) {
  const label = setLabelOf(set.label);
  return (
    <section aria-labelledby={`set-${set.id}`} className="flex flex-col gap-1.5">
      <h3 id={`set-${set.id}`} className={`font-display text-lead italic text-band-ink${set.label ? "" : " sr-only"}`}>
        {label}
        {set.band && <span className="ml-2 font-sans text-small not-italic text-body">({set.band})</span>}
      </h3>
      {set.lineup.length > 0 && <p className="text-small text-body">Lineup for this set: {set.lineup.join("; ")}</p>}
      {set.incomplete && <p className="text-small italic text-body">{set.incomplete}</p>}
      <SetNotes notes={set.notes} />
      {set.rows.length > 0 ? (
        <SortTable caption={label} columns={COLUMNS} defaults={DEFAULTS} anchor="setlist" rows={setRows(set.rows)} />
      ) : (
        <p className="italic text-body">{emptySetWords(set.satOut)}</p>
      )}
    </section>
  );
}

/**
 * What sits below the table on the Verbose and Sources views (round 3): Show notes, then Who
 * played and Recordings as cards in a row, then Written about, the Sources line and the citation.
 * The Sources view leaves out Who played (`lineup: false`), gives the recordings their footnotes,
 * and has the full source list in place of the Sources line (`withSourcesLink: false`). Each set's
 * notes sit above its table, so Show notes holds only the show's own notes.
 */
export function BelowTable({
  show,
  evidence,
  withSourcesLink,
  lineup = true,
  recordingSources,
}: {
  show: PublicShow;
  evidence: PublicShowEvidence;
  withSourcesLink: boolean;
  lineup?: boolean;
  recordingSources?: RecordingSources[];
}) {
  return (
    <div className="flex flex-col gap-8 pb-10">
      <ShowNotes notes={splitJournalNotes(show.notes).other} />
      <Journal show={show} />
      {((lineup && show.lineup.length > 0) || show.recordings.length > 0) && (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
          {lineup && <Lineup lineup={whoPlayed(show.lineup, show.sets)} card />}
          <Recordings recordings={show.recordings} sources={recordingSources} card />
        </div>
      )}
      <WrittenAbout writtenAbout={evidence.writtenAbout} mentionedIn={evidence.mentionedIn} />
      <div className="flex flex-col gap-4">
        {withSourcesLink && <SourcesLine labels={sourcesLine(evidence.citations)} slug={show.slug} />}
      </div>
    </div>
  );
}

/** The Verbose view's body: the segment table at the full width of the page column, then the cards below it. */
export function VerboseView({ show, sets, evidence }: { show: PublicShow; sets: DetailsSet[]; evidence: PublicShowEvidence }) {
  return (
    <div className="flex flex-col gap-8">
      <SegmentTable sets={sets} />
      <BelowTable show={show} evidence={evidence} withSourcesLink />
    </div>
  );
}

/** "Every segment in order": a heading, then one table per set. */
export function SegmentTable({ sets }: { sets: DetailsSet[] }) {
  return (
    <section aria-labelledby="setlist" data-segment-table className="flex flex-col gap-3">
      <h2 id="setlist" className="text-lead font-semibold text-band-ink">
        {SHOW_SECTION_TITLES.segments}
      </h2>
      {sets.length === 0 ? (
        <p className="italic text-body">No setlist is known.</p>
      ) : (
        <>
          <p className="text-small text-body">{SETLIST_COUNT_NOTE}</p>
          {/* Every set sorts by the same column: one sort in the address, one line of controls (HSA-557). */}
          <SortScope columns={COLUMNS} defaults={DEFAULTS} anchor="setlist">
            <div className="flex flex-col gap-6">
              {sets.map((set) => (
                <SetTable key={set.id} set={set} />
              ))}
            </div>
          </SortScope>
        </>
      )}
    </section>
  );
}
