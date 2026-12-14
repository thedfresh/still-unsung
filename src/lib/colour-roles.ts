/**
 * The colour roles of the admin (HSA-501): each state colour with its tint, in the words the
 * screen shows beside it. The colours are tokens in `src/app/globals.css`; this list names them for
 * the design page and for the contrast test. A state colour never stands alone: it has a word.
 */
export interface StateRole {
  /** The token name: `--color-<token>` is the text and border, `--color-<token>-tint` the fill. */
  token: "doubt" | "unsaved" | "proposed" | "notpublic" | "danger" | "source";
  word: string;
  /** What the colour means. */
  means: string;
  /** Full class names, so Tailwind finds them. */
  className: string;
}

export const STATE_ROLES: readonly StateRole[] = [
  { token: "doubt", word: "Probable", means: "a doubt about a fact", className: "border-doubt bg-doubt-tint text-doubt" },
  { token: "unsaved", word: "Unsaved", means: "a change not saved yet", className: "border-unsaved bg-unsaved-tint text-unsaved" },
  { token: "proposed", word: "Proposed", means: "an agent's proposal", className: "border-proposed bg-proposed-tint text-proposed" },
  { token: "notpublic", word: "Not public", means: "a record the public cannot see", className: "border-notpublic bg-notpublic-tint text-notpublic" },
  { token: "danger", word: "Delete", means: "a delete, or an error", className: "border-danger bg-danger-tint text-danger" },
  { token: "source", word: "Source in hand", means: "the source every cite mark cites", className: "border-source bg-source-tint text-source" },
];

/**
 * The heading strip of an admin detail card (HSA-525): one tint per kind of information, with its
 * ink for the heading's words. The colours are tokens in `src/app/globals.css`
 * (`--color-kind-<token>` and `--color-kind-<token>-tint`). The classes are `CARD_HEADING_CLASS`
 * in `src/components/admin/ui/styles.ts`.
 */
export interface KindRole {
  token: "played" | "words" | "notes" | "sources" | "facts";
  /** A heading of that kind, as the design page shows it. */
  heading: string;
  /** What the cards of that kind hold. */
  means: string;
}

export const KIND_ROLES: readonly KindRole[] = [
  { token: "played", heading: "How it was played", means: "how a segment was played: how much, the recording, the segue, who sang" },
  { token: "words", heading: "Words sung", means: "the words sung: passages, variants and renditions" },
  { token: "notes", heading: "Notes", means: "notes and page text" },
  { token: "sources", heading: "Sources", means: "sources and citations" },
  { token: "facts", heading: "About this record", means: "the facts about a record" },
];
