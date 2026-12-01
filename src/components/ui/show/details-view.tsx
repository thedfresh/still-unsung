import { MarkdownBody } from "@/components/ui/markdown-body";
import type { DetailLine, DetailsRow, DetailsSet, ReadingPiece } from "@/lib/shows/details";
import { SongTitle } from "./song-title";
import { SourceMarks } from "./source-marks";

/**
 * The Details view of a show (`?view=details`): every segment in order, one row each, with what
 * the read layer knows about it. Plain server HTML. The rows come from `src/lib/shows/details.ts`.
 */

function Lines({ lines }: { lines: DetailLine[] }) {
  if (lines.length === 0) return null;
  return (
    <dl className="mt-1 flex flex-col gap-0.5 text-small text-body">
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

function Facts({ row }: { row: DetailsRow }) {
  if (row.facts.length === 0 && row.notes.length === 0) return null;
  return (
    <div className="mt-0.5 text-small text-body">
      {row.facts.length > 0 && <p>{row.facts.join(" ")}</p>}
      {row.notes.map((note) => (
        <div key={note.id} className="italic">
          <MarkdownBody source={note.body} />
        </div>
      ))}
    </div>
  );
}

function Segue({ row }: { row: DetailsRow }) {
  if (!row.joinsNext) return null;
  return (
    <>
      {" "}
      <span aria-hidden="true" className="text-body">
        &gt;
      </span>
      <span className="sr-only"> (runs into the next segment)</span>
    </>
  );
}

function RowNumber({ row }: { row: DetailsRow }) {
  return <span className="pt-0.5 text-right text-small text-body tabular-nums">{row.number !== null ? `${row.number}.` : ""}</span>;
}

function Talk({ row }: { row: DetailsRow }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 py-1">
      <span />
      <div className="border-l-4 border-band-border bg-surface px-3 py-2">
        <span className="block text-label font-semibold uppercase tracking-wide text-body">
          {row.title}
          <SourceMarks notes={row.sourceNotes} />
        </span>
        {row.text ? (
          <p className={row.isWords ? "whitespace-pre-line italic" : ""}>{row.isWords ? `“${row.text}”` : row.text}</p>
        ) : (
          <p className="italic text-body">No summary yet.</p>
        )}
        <Facts row={row} />
        <Lines lines={row.lines} />
      </div>
    </li>
  );
}

function Song({ row }: { row: DetailsRow }) {
  return (
    <li id={`segment-${row.id}`} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 py-1">
      <RowNumber row={row} />
      <div className="min-w-0">
        <SongTitle title={row.title} href={row.href} />
        {row.continued && <span className="text-small text-body"> (continued)</span>}
        {row.aside && <span className="text-small text-body"> ({row.aside})</span>}
        <SourceMarks notes={row.sourceNotes} />
        <Segue row={row} />
        <Facts row={row} />
        <Lines lines={row.lines} />
        {row.children.length > 0 && (
          <div className="mt-2 rounded-card border border-line bg-surface px-2 py-1">
            <p className="text-label text-body">Inside {row.title}, in order:</p>
            <Rows rows={row.children} />
          </div>
        )}
      </div>
    </li>
  );
}

function Margin({ motifs }: { motifs: string[] }) {
  if (motifs.length === 0) return <div />;
  return (
    <ul role="list" aria-label="Motifs heard" className="flex flex-wrap gap-x-3 text-label font-semibold text-band-ink sm:flex-col sm:pt-1">
      {motifs.map((motif, i) => (
        <li key={`${motif}-${i}`}>
          <span aria-hidden="true">◆ </span>
          {motif}
        </li>
      ))}
    </ul>
  );
}

function NoteMarks({ pieceId, notes }: { pieceId: number; notes: number[] }) {
  return notes.map((n) => (
    <sup key={n} className="text-label">
      <a href={`#piece-${pieceId}-note-${n}`} className="inline-block min-w-6 px-0.5 text-center text-gold-darker underline">
        <span className="sr-only">Note </span>
        {n}
      </a>
    </sup>
  ));
}

/** The reading view of an improvised piece: its stretches in order, woven songs as one line, motifs in the margin, notes. */
function Reading({ id, piece }: { id: number; piece: ReadingPiece }) {
  return (
    <section aria-labelledby={`piece-${id}`} className="mt-2 rounded-card border border-line bg-paper px-3 py-3 sm:px-4">
      <h4 id={`piece-${id}`} className="text-lead font-semibold text-ink">
        {piece.title}: the reading view
      </h4>
      <p className="mb-2 text-small text-body">{piece.meta}</p>
      <ol role="list" className="flex flex-col gap-3">
        {piece.blocks.map((block) =>
          block.kind === "stretch" ? (
            <li key={block.id} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-4">
              <div className="min-w-0">
                <span className="block text-label font-semibold uppercase tracking-wide text-body">
                  {block.delivery}
                  <SourceMarks notes={block.sourceNotes} />
                </span>
                {block.text ? (
                  <p className={`whitespace-pre-line font-serif ${block.delivery === "Spoken" ? "italic" : ""}`}>
                    {block.text}
                    <NoteMarks pieceId={id} notes={block.notes} />
                  </p>
                ) : (
                  <p className="italic text-body">
                    No summary yet.
                    <NoteMarks pieceId={id} notes={block.notes} />
                  </p>
                )}
                {block.facts.length > 0 && <p className="text-small text-body">{block.facts.join(" ")}</p>}
              </div>
              <Margin motifs={block.motifs} />
            </li>
          ) : (
            <li key={block.id} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-4">
              <div className="min-w-0 rounded-control border-l-4 border-green bg-surface px-3 py-2 text-small">
                <span className="font-semibold text-ink">{block.title}</span>
                <SourceMarks notes={block.sourceNotes} /> · <span className="italic">{block.sung}</span>
                <NoteMarks pieceId={id} notes={block.notes} />
                {block.extra.map((text) => (
                  <span key={text} className="block text-body">
                    {text}
                  </span>
                ))}
              </div>
              <Margin motifs={block.motifs} />
            </li>
          ),
        )}
      </ol>
      {piece.notes.length > 0 && (
        <div className="mt-3 border-t border-line pt-2 text-small">
          <p className="font-semibold">Notes</p>
          <ol role="list" className="flex flex-col gap-0.5">
            {piece.notes.map((note) => (
              <li key={note.number} id={`piece-${id}-note-${note.number}`} className="flex gap-2">
                <span className="min-w-6 font-semibold">{note.number}.</span>
                <span>{note.text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function Piece({ row }: { row: DetailsRow }) {
  return (
    <li id={`segment-${row.id}`} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 py-1">
      <RowNumber row={row} />
      <div className="min-w-0">
        <SongTitle title={row.title} href={row.href} />
        <SourceMarks notes={row.sourceNotes} />
        <Segue row={row} />
        <Facts row={row} />
        <Lines lines={row.lines} />
        {row.piece && <Reading id={row.id} piece={row.piece} />}
      </div>
    </li>
  );
}

function Rows({ rows }: { rows: DetailsRow[] }) {
  return (
    <ol role="list" className="flex flex-col">
      {rows.map((row) =>
        row.kind === "talk" ? <Talk key={row.id} row={row} /> : row.kind === "piece" ? <Piece key={row.id} row={row} /> : <Song key={row.id} row={row} />,
      )}
    </ol>
  );
}

/** Every segment of every set, in order. */
export function DetailsView({ sets }: { sets: DetailsSet[] }) {
  if (sets.length === 0) return <p className="text-body italic">No setlist is known.</p>;
  return (
    <div className="flex flex-col gap-4">
      {sets.map((set) => (
        <section key={set.id} aria-labelledby={`set-${set.id}`}>
          <h3 id={`set-${set.id}`} className="mb-1 font-semibold text-ink">
            {set.label || "Set"}
            {set.band && <span className="ml-2 text-small font-normal text-body">({set.band})</span>}
          </h3>
          {set.lineup.length > 0 && <p className="mb-1 text-small text-body">Lineup for this set: {set.lineup.join("; ")}</p>}
          {set.notes.map((note) => (
            <div key={note.id} className="mb-2 text-small italic text-body">
              <MarkdownBody source={note.body} />
            </div>
          ))}
          {set.rows.length > 0 ? <Rows rows={set.rows} /> : <p className="text-body italic">No songs are known for this set.</p>}
        </section>
      ))}
    </div>
  );
}
