/**
 * The instruments a member shows (CONVENTIONS rule 1): the first non-empty list of these, in
 * order. The member's own (the entry's), then those recorded for them on the show, a set or a
 * segment, then the musician's default instruments. The band page, the show lineup and the set
 * lines all use this one rule.
 */
export function memberInstruments(...orders: readonly (readonly string[])[]): string[] {
  return [...(orders.find((names) => names.length > 0) ?? [])];
}

/** The display names of instrument rows, in the order given. */
export function instrumentNames(rows: readonly { instrument: { displayName: string } }[]): string[] {
  return rows.map((item) => item.instrument.displayName);
}
