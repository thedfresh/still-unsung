import { PublicText } from "@/components/ui/public-text";
import { SMALL_LABEL } from "@/components/ui/styles";
import type { ReadingPiece } from "@/lib/shows/reading-piece";
import { SourceMarks } from "./source-marks";

/**
 * The reading view of an improvised piece (Complete and Sources views): its stretches in order,
 * woven songs as one line, motifs in the margin, notes. It sits under the piece's row of the
 * segment table. Plain server HTML; the blocks come from `src/lib/shows/details.ts`.
 */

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

export function ReadingView({ id, piece }: { id: number; piece: ReadingPiece }) {
  return (
    <section aria-labelledby={`piece-${id}`} className="rounded-card border border-line bg-paper px-3 py-3 text-base sm:px-4">
      <h4 id={`piece-${id}`} className="text-lead font-semibold text-ink">
        {piece.title}: the reading view
      </h4>
      <p className="mb-2 text-small text-body">{piece.meta}</p>
      <ol role="list" className="flex flex-col gap-3">
        {piece.blocks.map((block) =>
          block.kind === "stretch" ? (
            <li key={block.id} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-4">
              <div className="min-w-0">
                <span className={`block ${SMALL_LABEL} text-body`}>
                  {block.delivery}
                  <SourceMarks notes={block.sourceNotes} />
                </span>
                {block.text ? (
                  <div className={`whitespace-pre-line text-ink ${block.delivery === "Spoken" ? "italic" : ""}`}>
                    <PublicText source={block.text} trailing={block.notes.length > 0 ? <NoteMarks pieceId={id} notes={block.notes} /> : undefined} />
                  </div>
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
                {block.curatorNotes.map((note) => (
                  <div key={note} className="text-body">
                    <PublicText source={note} />
                  </div>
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
                <div className="min-w-0">
                  <span>{note.text}</span>
                  {note.note && <PublicText source={note.note} />}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
