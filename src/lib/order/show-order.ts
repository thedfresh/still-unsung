/**
 * The one show order in code (HSA-270). The database view `show_order` gives every show an
 * ordinal (migration `20261202130000_show_order`); code that has the ordinals compares them here
 * and never compares date parts. Read the ordinal through `src/lib/data/order/`.
 */

/** A show, or a row about one, with its place in the show order. */
export interface Ordered {
  ordinal: number;
}

/** Compare two shows in the show order: earlier first. */
export function compareShowOrder(a: Ordered, b: Ordered): number {
  return a.ordinal - b.ordinal;
}
