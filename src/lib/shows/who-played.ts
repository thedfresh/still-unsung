/**
 * Who played (HSA-418, HSA-431): the show's lineup, then every guest of a set or of one song,
 * each with where they played ("in Set 2", "on Song A"). One person is one line: the places keep
 * the setlist order and the instruments are joined. A person on the show's own lines is not
 * listed again. The show's own lines come first: members, then guests. A song or a talk that a
 * set place of the same person covers is left out, unless it is less doubtful than the set. A
 * set's guest of a show with one set is the show's guest: no place is named, and it covers every
 * place. The words are `guestLine`'s. Pure: no database, no React.
 */
import type { GuestPlace } from "@/lib/data/wording/show-page";
import type { PublicLineupLine, PublicSet } from "@/lib/data/public/show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { setLabelOf } from "@/lib/data/wording";
import { titleOf } from "@/lib/shows/setlist";

const DOUBT: PublicLineupLine["certainty"][] = ["CONFIRMED", "PROBABLE", "POSSIBLE", "UNKNOWN"];
const doubtOf = (certainty: PublicLineupLine["certainty"]): number => DOUBT.indexOf(certainty);

/** One entry of a person: a place in the set at `set`, or the whole show (no place). */
interface Entry {
  line: PublicLineupLine;
  set: number;
  place: GuestPlace | null;
}

/** One person's entries as one line. */
function merge(own: Entry[]): PublicLineupLine {
  const most = (entries: Entry[]) => entries.reduce((worst, entry) => Math.max(worst, doubtOf(entry.line.certainty)), -1);
  const whole = most(own.filter((entry) => entry.place === null));
  // A song or a talk that the whole-show entry or its set entry covers adds nothing, unless it is less doubtful.
  const kept = own.filter((entry) => {
    if (whole >= 0) return entry.place === null;
    if (entry.place === null || entry.place.kind === "set") return true;
    const cover = most(own.filter((other) => other.set === entry.set && other.place?.kind === "set"));
    return cover < 0 || cover > doubtOf(entry.line.certainty);
  });
  const instruments = [...new Set(own.flatMap((entry) => entry.line.instruments))];
  const certainty = DOUBT[most(kept)];
  const where = kept.flatMap((entry) => (entry.place ? [entry.place] : []));
  return { ...own[0].line, instruments, certainty, where };
}

export function whoPlayed(lineup: readonly PublicLineupLine[], sets: readonly PublicSet[]): PublicLineupLine[] {
  // A person on the show's own lines (a member, or a guest of the whole show) gets no second line.
  const listed = new Set(lineup.flatMap((line) => (line.personId === undefined ? [] : [line.personId])));
  const entries = new Map<number, Entry[]>();
  const add = (line: PublicLineupLine, set: number, place: GuestPlace | null) => {
    if (line.role !== "guest") return;
    const key = line.personId ?? -line.id;
    if (listed.has(key)) return;
    const own = { line, set, place: place && { ...place, certainty: line.certainty } };
    entries.set(key, [...(entries.get(key) ?? []), own]);
  };
  sets.forEach((set, index) => {
    const setPlace = sets.length > 1 ? { kind: "set" as const, label: setLabelOf(set.label) } : null;
    for (const line of set.lineup) add(line, index, setPlace);
    for (const segment of set.segments) {
      const place = isTalk(segment) ? { kind: "talk" as const, label: "" } : { kind: "song" as const, label: titleOf(segment) };
      for (const line of segment.lineup) add(line, index, place);
    }
  });
  return [...lineup, ...[...entries.values()].map(merge)];
}
