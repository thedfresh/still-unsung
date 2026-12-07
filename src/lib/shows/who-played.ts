/**
 * Who played (HSA-418): the show's lineup, then every guest of a set or of one song, each with
 * where they played ("in Set 2", "on Song A"). One person is one line: their places and instruments are joined, and a person on the show's own lines is not listed again. The show's own lines come first: members, then
 * guests. A set's guest of a show with one set is the show's guest: no place is named. The words
 * are `guestLine`'s. Pure: no database, no React.
 */
import type { GuestPlace } from "@/lib/data/wording/show-page";
import type { PublicLineupLine, PublicSet } from "@/lib/data/public/show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { setLabelOf } from "@/lib/data/wording";
import { titleOf } from "@/lib/shows/setlist";

const DOUBT: PublicLineupLine["certainty"][] = ["CONFIRMED", "PROBABLE", "POSSIBLE", "UNKNOWN"];

export function whoPlayed(lineup: readonly PublicLineupLine[], sets: readonly PublicSet[]): PublicLineupLine[] {
  // A person on the show's own lines (a member, or a guest of the whole show) gets no second line.
  const listed = new Set(lineup.flatMap((line) => (line.personId === undefined ? [] : [line.personId])));
  const guests = new Map<number, PublicLineupLine>();
  const add = (line: PublicLineupLine, place: GuestPlace | null) => {
    if (line.role !== "guest") return;
    const key = line.personId ?? -line.id;
    if (listed.has(key)) return;
    const before = guests.get(key);
    const where = [...(before?.where ?? []), ...(place ? [place] : [])];
    if (!before) return void guests.set(key, { ...line, where });
    const instruments = [...new Set([...before.instruments, ...line.instruments])];
    const certainty = DOUBT[Math.max(DOUBT.indexOf(before.certainty), DOUBT.indexOf(line.certainty))];
    guests.set(key, { ...before, instruments, certainty, where });
  };
  for (const set of sets) {
    const setPlace = sets.length > 1 ? { kind: "set" as const, label: setLabelOf(set.label) } : null;
    for (const line of set.lineup) add(line, setPlace);
    for (const segment of set.segments) {
      const place = isTalk(segment) ? { kind: "talk" as const, label: "" } : { kind: "song" as const, label: titleOf(segment) };
      for (const line of segment.lineup) add(line, place);
    }
  }
  return [...lineup, ...guests.values()];
}
