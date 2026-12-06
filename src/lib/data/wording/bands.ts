/**
 * The words of the band editor's checks and review (HSA-247). Pure: no database, no React.
 */

const showsWord = (count: number) => (count === 1 ? "show" : "shows");

/** The review line for a change of members that gives some shows of the band another lineup. */
export function lineupChangeWords(touched: number): string {
  return `This change gives ${touched} ${showsWord(touched)} of the band another lineup: the lineup of a show starts from the band's members.`;
}

/** The check line for shows no member's dates reach. */
export function outsideMembersWords(count: number): string {
  return `${count} ${showsWord(count)} of the band ${count === 1 ? "is" : "are"} outside every member's dates.`;
}

/** The check line for a member with no dates. */
export function undatedMemberWords(name: string): string {
  return `${name} has no dates: the person counts as a member of every show.`;
}
