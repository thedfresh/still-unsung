/** The id of a footnote in the Sources view's list. */
export const sourceNoteId = (n: number) => `source-${n}`;

/** Footnote markers of the Sources view: each links to its footnote in the source list. */
export function SourceMarks({ notes }: { notes: number[] }) {
  return notes.map((n) => (
    <sup key={n} className="text-label">
      <a href={`#${sourceNoteId(n)}`} className="inline-block min-w-6 px-0.5 text-center text-gold-darker underline">
        <span className="sr-only">Source note </span>
        {n}
      </a>
    </sup>
  ));
}
