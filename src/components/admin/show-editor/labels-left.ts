/**
 * The labels-left grid of the show editor (HSA-361, HSA-517): a fact line's label in a column on
 * the left, then its controls. The column is `--line-label` wide (120 px when unset); a narrow
 * column of the show editor sets it smaller. Below 640 px the label sits above the controls.
 *
 * The other record screens put each label above its field, inside an open card (HSA-527): the
 * shared `Line` and `PickerLine` use this grid only where the show editor's groups ask for it.
 * The show editor moves to cards in HSA-533; this file goes then.
 */
export const LABELS_LEFT_GRID = "grid min-w-0 gap-x-2 sm:grid-cols-[var(--line-label,7.5rem)_minmax(0,1fr)]";
