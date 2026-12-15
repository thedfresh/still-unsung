/**
 * The words of the band editor's checks and review (HSA-247). Pure: no database, no React.
 */

import { itemName } from "@/lib/data/labels/item-label";

const showsWord = (count: number) => (count === 1 ? "show" : "shows");

/** The review line for a change of members that gives some shows of the band another lineup. */
export function lineupChangeWords(touched: number): string {
  return `This change gives ${touched} ${showsWord(touched)} of the band another lineup: the lineup of a show starts from the band's members.`;
}

/** The check line for shows no member's dates reach. */
export function outsideMembersWords(count: number): string {
  return `${count} ${showsWord(count)} of the band ${count === 1 ? "is" : "are"} outside every member's dates.`;
}

/** What a member is called in its row and its fields' labels (HSA-536): the person's name, never "member 1". */
export function memberName(personLabel: string): string {
  return itemName(personLabel, "member");
}

/** The years a member was in the band, from the typed years: "1977–1978", "from 1977", "to 1978", "dates not known". */
export function memberYearsWords(year: string, endYear: string): string {
  const from = year.trim();
  const to = endYear.trim();
  if (from !== "" && to !== "") return from === to ? from : `${from}–${to}`;
  if (from !== "") return `from ${from}`;
  if (to !== "") return `to ${to}`;
  return "dates not known";
}

/** A closed member's line (HSA-536): "Robert Hunter · vocals, guitar · 1977–1978 · sings". */
export function memberLineWords(row: { personLabel: string; instruments: readonly string[]; year: string; endYear: string; sings: boolean }): string {
  const parts = [memberName(row.personLabel), row.instruments.join(", "), memberYearsWords(row.year, row.endYear), row.sings ? "sings" : ""];
  return parts.filter((part) => part !== "").join(" · ");
}

/** The check line for a member with no dates. */
export function undatedMemberWords(name: string): string {
  return `${name} has no dates: the person counts as a member of every show.`;
}
