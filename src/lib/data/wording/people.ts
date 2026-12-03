/**
 * Plain words for the public band and people pages (HSA-254). Pure: no database, no React.
 */

/** "3 members", "1 member", "No members". */
export function membersText(count: number): string {
  if (count === 0) return "No members";
  return `${count} ${count === 1 ? "member" : "members"}`;
}

interface Span {
  totalShows: number;
  /** The first and last show date in words. */
  first: string | null;
  last: string | null;
}

function span(facts: Span, verb: string): string {
  if (facts.totalShows === 0 || !facts.first || !facts.last) return `The archive records no show ${verb} yet.`;
  if (facts.totalShows === 1) return `The archive records one show ${verb}, on ${facts.first}.`;
  return `The archive records ${facts.totalShows} shows ${verb}, from ${facts.first} to ${facts.last}.`;
}

/** The summary paragraph at the top of a band page, built from the data (SEO rules, section 7). */
export function bandSummary(facts: Span & { name: string; isHunterBand: boolean; members: number }): string {
  const what = facts.isHunterBand ? `${facts.name} is one of Robert Hunter's own bands.` : `${facts.name} is a band that Robert Hunter sat in with.`;
  const who = facts.members === 0 ? "" : ` The archive lists ${membersText(facts.members).toLowerCase()}.`;
  return `${what}${who} ${span(facts, "by the band")}`;
}

/** The summary paragraph at the top of a person page. It says what the archive records, never more. */
export function personSummary(facts: Span & { name: string; instruments: string[]; asMember: number; asGuest: number }): string {
  const plays = facts.instruments.length > 0 ? ` plays ${facts.instruments.slice(0, 3).join(", ")}` : " appears in the archive";
  const role = facts.totalShows === 0 ? "" : ` Of those, ${facts.asMember} as a member of a band and ${facts.asGuest} as a guest.`;
  return `${facts.name}${plays}. ${span(facts, "with them")}${role}`;
}

/** The bill line of a band or person page: "Shared a bill with Hunter at 3 shows; Hunter opened for them at 2". Null when none. */
export function billLineText(lines: { shared: number; openedFor: number }): string | null {
  if (lines.shared === 0) return null;
  const shared = `Shared a bill with Hunter at ${lines.shared} ${lines.shared === 1 ? "show" : "shows"}`;
  return lines.openedFor === 0 ? `${shared}.` : `${shared}; Hunter opened for them at ${lines.openedFor}.`;
}
