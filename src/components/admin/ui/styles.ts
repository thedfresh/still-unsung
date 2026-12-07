// Class strings of the admin parts. Full class names, so Tailwind finds them.
// Carried over from the design system (buttons, forms, data), not rule for rule:
// primary uses gold-darker, because white on gold has too little contrast for small text.
// Every control is at least 44 px tall (WCAG 2.2 target size, phone and tablet first).

const BUTTON_BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 text-small font-semibold no-underline transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-wait";

export const BUTTON_CLASS = {
  primary: `${BUTTON_BASE} border-2 border-gold-darker bg-gold-darker text-paper hover:border-ink hover:bg-ink`,
  save: `${BUTTON_BASE} border-2 border-green-dark bg-green-dark text-paper hover:border-green-darker hover:bg-green-darker`,
  secondary: `${BUTTON_BASE} border-2 border-muted bg-paper text-body hover:border-ink hover:bg-surface`,
  quiet: `${BUTTON_BASE} border-2 border-transparent bg-transparent text-gold-darker hover:bg-surface`,
  danger: `${BUTTON_BASE} border-2 border-danger bg-danger text-paper hover:border-danger-dark hover:bg-danger-dark`,
  /** HSA-232: the show editor's notice of an agent's proposal, in the proposal's colour. */
  proposed: `${BUTTON_BASE} border-2 border-proposed bg-paper text-proposed hover:bg-surface`,
} as const;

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

/** Text input, select and textarea. */
export const INPUT_CLASS =
  "min-h-11 w-full min-w-0 rounded-control border-2 border-muted bg-paper px-3 py-2 text-base font-normal text-ink placeholder:text-muted focus-visible:border-gold-darker disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted aria-invalid:border-danger";

/** A field: label above the control, hint and error below. */
export const FIELD_CLASS = "flex min-w-0 flex-col gap-1 text-small font-semibold text-body";
export const LABEL_CLASS = "text-small font-semibold text-body";
export const HINT_CLASS = "text-small text-muted";
export const ERROR_CLASS = "text-small font-semibold text-danger";

/** A checkbox or radio with its label: the whole row is the touch target. */
export const CHOICE_CLASS = "flex min-h-11 items-center gap-3 text-base";
export const CHOICE_INPUT_CLASS = "size-6 shrink-0 accent-gold-darker";

// Compact controls (HSA-361), for dense editors on a wide screen: 32 px tall, sized to their
// content, never under the 24 px target of WCAG 2.2. The 44 px controls above stay the default.

/** A compact text input or select: 32 px tall, as wide as its content or its own width class. */
export const COMPACT_INPUT_CLASS =
  "h-8 min-w-0 max-w-full rounded-control border border-muted bg-paper px-2 py-0 text-small font-normal text-ink placeholder:text-muted focus-visible:border-gold-darker disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted aria-invalid:border-danger";
/** A compact textarea: the input's look, with its own height from `rows`. */
export const COMPACT_TEXTAREA_CLASS =
  "w-full min-w-0 rounded-control border border-muted bg-paper px-2 py-1 text-small font-normal text-ink placeholder:text-muted focus-visible:border-gold-darker disabled:cursor-not-allowed disabled:bg-surface aria-invalid:border-danger";
/** A small text button ("Find work", "Clear work"): underlined words, 24 px tall. */
export const TEXT_BUTTON_CLASS =
  "inline-flex min-h-6 items-center rounded-control px-1 text-small font-semibold text-gold-darker underline underline-offset-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60";
/** A compact check box or radio with its label, 24 px tall. */
export const COMPACT_CHOICE_CLASS = "inline-flex min-h-6 items-center gap-1.5 text-small text-body";
export const COMPACT_CHOICE_INPUT_CLASS = "size-4 shrink-0 accent-gold-darker";
/** The label column of a compact line: 120 px, beside the control from 640 px wide. */
export const LINE_LABEL_CLASS = "flex min-h-8 items-center text-small font-semibold text-body";

export const CARD_CLASS = "min-w-0 break-words rounded-card border border-line bg-paper p-4 shadow-card";
/** A row of a list: the table style for narrow screens. */
export const ROW_CLASS = "min-w-0 break-words rounded-card border border-line bg-paper p-3 shadow-card";
export const LINK_CLASS = "inline-flex min-h-11 items-center font-semibold text-gold-darker underline underline-offset-2 hover:text-ink";

export const TABLE_WRAP_CLASS = "overflow-x-auto rounded-card border border-line";
export const TABLE_CLASS = "w-full border-collapse text-left text-small";
export const TH_CLASS = "border-b border-line bg-surface px-3 py-3 font-semibold text-body";
export const TD_CLASS = "border-b border-line px-3 py-2 text-body";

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
