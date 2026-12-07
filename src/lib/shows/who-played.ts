/**
 * Who played (HSA-418): the show's lineup, then every guest of a set or of one song, each with
 * where they played ("in Set 2", "on Song A"). The show's own lines come first: members, then
 * guests. A set's guest of a show with one set is the show's guest: no place is named. The words
 * are `guestLine`'s. Pure: no database, no React.
 */
import type { PublicLineupLine, PublicSet } from "@/lib/data/public/show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { setLabelOf } from "@/lib/data/wording";
import { titleOf } from "@/lib/shows/setlist";

export function whoPlayed(lineup: readonly PublicLineupLine[], sets: readonly PublicSet[]): PublicLineupLine[] {
  const guests: PublicLineupLine[] = [];
  for (const set of sets) {
    const setPlace = sets.length > 1 ? { kind: "set" as const, label: setLabelOf(set.label) } : null;
    for (const line of set.lineup) if (line.role === "guest") guests.push({ ...line, where: setPlace });
    for (const segment of set.segments) {
      const place = isTalk(segment) ? { kind: "talk" as const, label: "" } : { kind: "song" as const, label: titleOf(segment) };
      for (const line of segment.lineup) if (line.role === "guest") guests.push({ ...line, where: place });
    }
  }
  return [...lineup, ...guests];
}
