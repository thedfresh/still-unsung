import type { ClaimLine, ShowSourcesView } from "@/lib/shows/sources";
import { HEADING } from "@/components/ui/styles";
import { SourceMarks, sourceNoteId } from "./source-marks";

/**
 * The sections of the Sources view of a show (`?view=sources`, HSA-260). Plain server HTML,
 * read-only: editing is on the admin screens. The content comes from `src/lib/shows/sources.ts`.
 */

/** The kinds of evidence, worked out from the citations (item 29). */
export function Evidence({ labels }: { labels: string[] }) {
  if (labels.length === 0) return <p className="text-small text-body">No source is recorded for this show yet.</p>;
  return (
    <p className="flex flex-wrap items-center gap-1 text-small text-body">
      <span className="font-semibold">Evidence:</span>
      {labels.map((label) => (
        <span key={label} className="rounded-pill bg-surface px-2 py-0.5 text-ink">
          {label}
        </span>
      ))}
      <span>(from the citations below)</span>
    </p>
  );
}

/** The show's claims and where they come from: date, status, place, bill, billing, setlist, lineup. */
export function Claims({ claims }: { claims: ClaimLine[] }) {
  return (
    <section aria-labelledby="claims" className="flex flex-col gap-2">
      <h2 id="claims" className="text-lead font-semibold text-band-ink">
        The claims and where they come from
      </h2>
      <dl className="flex flex-col gap-1">
        {claims.map((claim, i) => (
          <div key={`${claim.label}-${i}`} className="grid grid-cols-1 gap-x-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="font-semibold text-body">{claim.label}</dt>
            <dd className="min-w-0 break-words">
              {claim.value}
              <SourceMarks notes={claim.notes} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The full source list: every footnote, then each source with the notes that cite it. */
export function SourceList({ view }: { view: ShowSourcesView }) {
  return (
    <section aria-labelledby="sources" className="flex flex-col gap-3 border-t border-line pt-3">
      <h2 id="sources" className={HEADING}>
        Sources
      </h2>
      {view.notes.length === 0 ? (
        <p className="text-body italic">No claim on this page has a citation yet.</p>
      ) : (
        <ol role="list" className="flex flex-col gap-2 text-small">
          {view.notes.map((note) => (
            <li key={note.number} id={sourceNoteId(note.number)} className="flex gap-2">
              <span className="min-w-6 font-semibold">{note.number}.</span>
              <div className="min-w-0 break-words">
                <p className="font-semibold text-ink">{note.claim}</p>
                {note.lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
      {view.sources.length > 0 && (
        <div>
          <h3 className="font-semibold text-ink">Every source cited</h3>
          <ul role="list" className="flex flex-col gap-1 text-small">
            {view.sources.map((source) => (
              <li key={source.key} className="break-words">
                {source.label}: {source.notes.length === 1 ? "note" : "notes"}
                <SourceMarks notes={source.notes} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
