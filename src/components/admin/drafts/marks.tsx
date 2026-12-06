import type { ChangeKind } from "@/lib/shows/draft";

// Full class names, so Tailwind finds them. A coloured edge, and a word for readers who do not see colour.
const EDGE: Record<ChangeKind, string> = {
  new: "border-l-4 border-l-green-dark",
  changed: "border-l-4 border-l-gold-darker",
  removed: "border-l-4 border-l-danger",
};
const MARK_WORD: Record<ChangeKind, string> = { new: "New", changed: "Changed", removed: "Removed" };

/** The class of a row of a draft with a mark: a coloured edge. A removed row is struck through. */
export const markClass = (kind: ChangeKind | undefined) => (kind ? `${EDGE[kind]}${kind === "removed" ? " line-through" : ""}` : "");

/**
 * HSA-232: the mark of an agent's proposal, the same edge in its own colour. A line the draft
 * marks keeps the draft's edge; the proposal's word still shows beside it.
 */
export const proposedClass = (kind: ChangeKind | undefined, draftKind?: ChangeKind) => (kind && !draftKind ? "border-l-4 border-l-proposed" : "");

/** The word of a proposal's mark, in the proposal's colour, with "Proposed" for a screen reader. */
export function ProposedWord({ kind }: { kind: ChangeKind | undefined }) {
  if (!kind) return null;
  return (
    <span data-proposed={kind} className="inline-flex w-fit items-center rounded-pill border border-proposed px-2 py-0.5 text-label font-semibold text-proposed">
      <span className="sr-only">Proposed: </span>
      {MARK_WORD[kind]}
    </span>
  );
}

/** The draft's word, then the proposal's word, of one line. */
export function MarkWords({ draft, proposed }: { draft: ChangeKind | undefined; proposed: ChangeKind | undefined }) {
  return (
    <>
      <MarkWord kind={draft} />
      <ProposedWord kind={proposed} />
    </>
  );
}

/** The word that names a mark, so colour is not the only sign. */
export function MarkWord({ kind }: { kind: ChangeKind | undefined }) {
  if (!kind) return null;
  const tone = kind === "new" ? "text-green-dark border-green-dark" : kind === "changed" ? "text-gold-darker border-gold-darker" : "text-danger border-danger";
  return <span className={`inline-flex w-fit items-center rounded-pill border px-2 py-0.5 text-label font-semibold ${tone}`}>{MARK_WORD[kind]}</span>;
}
