// Class strings of the admin parts. Full class names, so Tailwind finds them.
// The "warm cards" look (HSA-525): white cards on the sand ground, the sizes of the admin mockup
// of 2026-12-14. A button is 40 px tall, a text box 44 px, a filter chip 40 px and a toggle chip
// 36 px: all over the 24 px target of WCAG 2.2. Gold fills only Save. White on gold has too little
// contrast, so Save's words are ink; under the pointer it turns gold-darker with white words.

const BUTTON_BASE =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-button border px-3.5 py-1.5 text-small font-semibold no-underline transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-wait";

export const BUTTON_CLASS = {
  /** The main action of a form that is not a save ("Sign in", "Merge", "Next"): ink, never gold. */
  primary: `${BUTTON_BASE} border-ink bg-ink text-paper hover:border-body hover:bg-body`,
  /** Save: the only gold control of the admin. */
  save: `${BUTTON_BASE} border-gold bg-gold text-ink hover:border-gold-darker hover:bg-gold-darker hover:text-paper`,
  secondary: `${BUTTON_BASE} border-ground-line bg-paper text-ink hover:border-field-line hover:bg-panel`,
  quiet: `${BUTTON_BASE} border-transparent bg-transparent text-ink underline underline-offset-2 hover:bg-panel`,
  /** A button that adds a row or a part ("Add a note", "Add a name"): a dashed edge. */
  add: `${BUTTON_BASE} border-dashed border-add-line bg-paper font-normal text-ground-muted hover:border-ground-muted hover:text-ink`,
  danger: `${BUTTON_BASE} border-danger bg-danger text-paper hover:border-danger-dark hover:bg-danger-dark`,
  /** HSA-232: the show editor's notice of an agent's proposal, in the proposal's colour. */
  proposed: `${BUTTON_BASE} border-proposed bg-paper text-proposed hover:bg-panel`,
  /** HSA-539: the cite form's "Add the citation", in the sources' blue. */
  source: `${BUTTON_BASE} border-source bg-source text-white hover:border-ink hover:bg-ink`,
} as const;

/**
 * A support chip of the cite form ("A source", "A recording", "Someone told us", HSA-539): a 40 px
 * pill around a hidden radio button. Picked, it is filled in the sources' blue.
 */
export const SUPPORT_CHIP_CLASS =
  "inline-flex min-h-10 cursor-pointer items-center rounded-full border border-source/40 bg-paper px-3.5 text-small font-semibold text-source transition-colors hover:border-source has-checked:border-source has-checked:bg-source has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";

/**
 * A filter chip of an index (year, band, "Words not done"): a 40 px pill. Set, it is white with a
 * small lift; not set, it is a dashed outline. Use `aria-pressed` on a button for the state.
 */
export const FILTER_CHIP_CLASS =
  "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-dashed border-add-line bg-transparent px-3.5 text-small text-ground-muted transition-colors hover:border-ground-muted hover:text-ink aria-pressed:border-solid aria-pressed:border-transparent aria-pressed:bg-paper aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-lift disabled:cursor-not-allowed disabled:opacity-60";

/**
 * A toggle chip in a card ("Cut at the start", "Gaps"): a 36 px pill. Off, it is a dashed outline
 * in muted words; on, it is filled with the doubt tint and the word ends in ✓. Use `aria-pressed`.
 */
export const TOGGLE_CHIP_CLASS =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-add-line bg-paper px-3 text-small text-muted transition-colors hover:border-ground-muted hover:text-ink aria-pressed:border-solid aria-pressed:border-transparent aria-pressed:bg-doubt-tint aria-pressed:text-doubt disabled:cursor-not-allowed disabled:opacity-60";

/**
 * A tab as a chip (HSA-541: the tabs of Changes and Settings): a 40 px pill on the sand. The open
 * tab is white with a small lift, as a raised choice; the others are a dashed outline.
 */
export const TAB_CHIP_CLASS =
  "inline-flex min-h-10 items-center rounded-full border border-dashed border-add-line px-3.5 text-small text-ground-muted no-underline transition-colors hover:border-ground-muted hover:text-ink aria-[current=page]:border-solid aria-[current=page]:border-transparent aria-[current=page]:bg-paper aria-[current=page]:font-semibold aria-[current=page]:text-ink aria-[current=page]:shadow-lift";

/** A chip in a card that opens a choice ("Complete ▾", "Sung by … ▾"): a 36 px pill with a solid edge. */
export const CHOICE_CHIP_CLASS =
  "inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-ground-line bg-paper px-3 text-small text-ink transition-colors hover:border-field-line hover:bg-panel disabled:cursor-not-allowed disabled:opacity-60";

/**
 * The cards of the admin. A list card and a panel card: white, 12 px corners, the soft shadow, on
 * the sand ground. An inner card sits in a panel, on the panel colour: 10 px corners, a hairline
 * edge. Its heading is a tinted strip by kind of information (`CARD_HEADING_CLASS`).
 */
export const ADMIN_CARD_CLASS = "min-w-0 overflow-hidden rounded-admin-card bg-editing shadow-soft";
// No `overflow-hidden`: a row's ⋯ menu and a "How sure" menu open below their row, past the card's lower edge (HSA-527).
export const INNER_CARD_CLASS = "min-w-0 break-words rounded-inner-card border border-hairline bg-editing px-4 pb-3.5 shadow-soft";
/** The ground of a panel, under its inner cards. */
export const PANEL_GROUND_CLASS = "bg-panel";

/** The strip rounds its own top corners (the card's radius less its 1 px edge), as the card does not clip it. */
const CARD_HEADING_BASE = "-mx-4 mb-3 rounded-t-[calc(var(--radius-inner-card)-1px)] px-4 py-2 text-small font-bold";
/** The heading strip of an inner card, one tint per kind (`KIND_ROLES` in `src/lib/colour-roles.ts`). */
export const CARD_HEADING_CLASS = {
  played: `${CARD_HEADING_BASE} bg-kind-played-tint text-kind-played`,
  words: `${CARD_HEADING_BASE} bg-kind-words-tint text-kind-words`,
  notes: `${CARD_HEADING_BASE} bg-kind-notes-tint text-kind-notes`,
  sources: `${CARD_HEADING_BASE} bg-kind-sources-tint text-kind-sources`,
  facts: `${CARD_HEADING_BASE} bg-kind-facts-tint text-kind-facts`,
} as const;
export type CardKind = keyof typeof CARD_HEADING_CLASS;

/**
 * A row of a list in its states. Selected: the band tint, a little deeper, with a 1 px ring inside
 * it (never an outline). Changed and not saved: the unsaved green, with its words in green ink.
 * Put the band's theme class on the list, so the selected row takes the band's colour.
 */
export const SELECTED_ROW_CLASS = "bg-band-selected font-semibold inset-ring inset-ring-band-selected-ring";
export const CHANGED_ROW_CLASS = "bg-unsaved-tint text-unsaved";

/**
 * Adds 4 px above and below a 36 px control, so its hit area is 44 px (WCAG 2.2 target size)
 * while it looks 36 px tall. Put it beside `h-9`.
 */
export const HIT = "relative after:absolute after:-inset-y-1 after:inset-x-0";

export type ButtonVariant = keyof typeof BUTTON_CLASS;

/**
 * A control on the one line of a setlist row (HSA-349) or of a lyric place (HSA-370): 28 px
 * square, in place at all times. At 1280 px and wider: muted at rest, at full strength while the
 * line is hovered or holds the focus. Under 1280 px (tablets, HSA-362): at full strength always,
 * as a touch screen has no hover. The line is the `group/row`.
 */
export const ROW_CONTROL_CLASS =
  "inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-control border border-transparent px-1 text-small text-muted transition-colors hover:bg-surface group-hover/row:border-line group-hover/row:text-ink group-focus-within/row:border-line group-focus-within/row:text-ink focus-visible:border-ink focus-visible:text-ink max-xl:border-line max-xl:text-ink disabled:cursor-not-allowed disabled:opacity-60";

/** Text input, select and textarea: 44 px tall, 16 px words, 8 px corners. */
export const INPUT_CLASS =
  "min-h-11 w-full min-w-0 rounded-button border border-field-line bg-paper px-3 py-2 text-base font-normal text-ink placeholder:text-muted focus-visible:border-ink disabled:cursor-not-allowed disabled:bg-panel disabled:text-muted aria-invalid:border-2 aria-invalid:border-danger";

/** A field: label above the control, hint and error below. */
export const FIELD_CLASS = "flex min-w-0 flex-col gap-1 text-small font-semibold text-body";
export const LABEL_CLASS = "text-small font-semibold text-body";
export const HINT_CLASS = "text-small text-muted";
export const ERROR_CLASS = "text-small font-semibold text-danger";

/** A checkbox or radio with its label: the whole row is the touch target. */
export const CHOICE_CLASS = "flex min-h-11 items-center gap-3 text-base";
export const CHOICE_INPUT_CLASS = "size-6 shrink-0 accent-ink";

// Compact controls (HSA-361), for dense editors on a wide screen: 32 px tall, sized to their
// content, never under the 24 px target of WCAG 2.2. The 44 px controls above stay the default.

/** A compact text input or select: 32 px tall, as wide as its content or its own width class. */
export const COMPACT_INPUT_CLASS =
  "h-8 min-w-0 max-w-full rounded-control border border-muted bg-paper px-2 py-0 text-small font-normal text-ink placeholder:text-muted focus-visible:border-ink disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted aria-invalid:border-danger";
/** A compact textarea: the input's look, with its own height from `rows`. */
export const COMPACT_TEXTAREA_CLASS =
  "w-full min-w-0 rounded-control border border-muted bg-paper px-2 py-1 text-small font-normal text-ink placeholder:text-muted focus-visible:border-ink disabled:cursor-not-allowed disabled:bg-surface aria-invalid:border-danger";
/** A small text button ("Find work", "Clear work"): underlined words, 24 px tall. */
export const TEXT_BUTTON_CLASS =
  "inline-flex min-h-6 items-center rounded-control px-1 text-small font-semibold text-ink underline underline-offset-2 hover:text-body disabled:cursor-not-allowed disabled:opacity-60";
/** A compact check box or radio with its label, 24 px tall. */
export const COMPACT_CHOICE_CLASS = "inline-flex min-h-6 items-center gap-1.5 text-small text-body";
export const COMPACT_CHOICE_INPUT_CLASS = "size-4 shrink-0 accent-ink";
/** The label column of a compact line: 120 px, beside the control from 640 px wide. */
export const LINE_LABEL_CLASS = "flex min-h-8 items-center text-small font-semibold text-body";

// The table is shared with the public pages (Markdown text): one definition, in the shared styles.
// The admin card has the warm-cards look; the public card keeps its own.
export { TABLE_CLASS, TABLE_WRAP_CLASS, TD_CLASS, TH_CLASS } from "@/components/ui/styles";
/** A box of the admin: a white card with a hairline edge and the soft shadow. */
export const CARD_CLASS = "min-w-0 break-words rounded-inner-card border border-hairline bg-editing p-4 shadow-soft";
/** A row of a list: the table style for narrow screens. */
export const ROW_CLASS = "min-w-0 break-words rounded-inner-card border border-hairline bg-editing p-3 shadow-soft";
/** A link of the admin: ink, never gold (gold is for Save only). Under the pointer its line thickens. */
export const LINK_CLASS = "inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-2 hover:decoration-2";


const BADGE_BASE = "inline-flex items-center rounded-pill border px-2 py-0.5 text-label font-semibold";
export const BADGE_CLASS = {
  neutral: `${BADGE_BASE} border-muted bg-surface text-body`,
  private: `${BADGE_BASE} border-gold-darker bg-paper text-gold-darker`,
  info: `${BADGE_BASE} border-ink bg-ink text-paper`,
  warning: `${BADGE_BASE} border-warning bg-paper text-warning`,
} as const;
export type BadgeTone = keyof typeof BADGE_CLASS;

export const MESSAGE_CLASS = {
  success: "flex flex-col gap-2 rounded-card border-2 border-green-dark bg-paper p-3 text-green-dark",
  error: "flex flex-col gap-2 rounded-card border-2 border-danger bg-paper p-3 text-danger",
  info: "flex flex-col gap-2 rounded-card border-2 border-gold-darker bg-paper p-3 text-ink",
} as const;
export type MessageTone = keyof typeof MESSAGE_CLASS;

/**
 * The icon button of `IconAction` (HSA-364): × takes something off a line, a trash icon deletes a
 * record. 28 px square, in place at all times. Like the row controls: at 1280 px and wider, muted
 * at rest and at full strength on hover, on focus or while its line (`group/row`) is hovered or
 * holds the focus; under 1280 px at full strength always. Use it only through `IconAction`.
 */
export const ICON_ACTION_CLASS =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-control border border-transparent text-base leading-none text-muted transition-colors hover:border-line hover:bg-surface hover:text-ink focus-visible:border-ink focus-visible:text-ink group-hover/row:border-line group-hover/row:text-ink group-focus-within/row:border-line group-focus-within/row:text-ink max-xl:border-line max-xl:text-ink disabled:cursor-not-allowed disabled:opacity-60";
