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

/** The word that names a mark, so colour is not the only sign. */
export function MarkWord({ kind }: { kind: ChangeKind | undefined }) {
  if (!kind) return null;
  const tone = kind === "new" ? "text-green-dark border-green-dark" : kind === "changed" ? "text-gold-darker border-gold-darker" : "text-danger border-danger";
  return <span className={`inline-flex w-fit items-center rounded-pill border px-2 py-0.5 text-label font-semibold ${tone}`}>{MARK_WORD[kind]}</span>;
}
