/**
 * The plan for the realistic generated archive (HSA-289): plain data, no database. The seed
 * (`realistic-seed.ts`) writes it. The numbers match the design's size:
 * 850 shows, about 10,000 segments, 450 works, 250 people. Everything is invented, and a fixed seed
 * makes every run the same.
 *
 * Every private record, and every private field, carries the text `zzleak` in its name, slug or
 * value. A normal name never has it, so one test can search any result for it (the leak test).
 */
export const LEAK_MARK = "zzleak";

/**
 * The marks of the seven kinds the curator keeps private (HSA-319, docs/CONVENTIONS.md section 13),
 * lower case. Each starts with `LEAK_MARK`, so the generic check finds them too; the leak test also
 * checks each kind on its own, so a leak names its kind. A private show or venue is also found by
 * its ID.
 */
export const ITEM_MARKS = {
  "private notes": [`${LEAK_MARK} private note`],
  "whole shows": [`${LEAK_MARK}-show-`],
  "a private venue": [`${LEAK_MARK} private venue`, `${LEAK_MARK}-venue-`],
  "private sources": [`${LEAK_MARK} private source`, `${LEAK_MARK}-private-source`, `${LEAK_MARK} stored text`],
  "guide pages": [`${LEAK_MARK} guide`, `${LEAK_MARK}-guide`],
  "rights-limited lyrics": [`${LEAK_MARK} words`, `${LEAK_MARK} wording`],
  "citation notes": [`${LEAK_MARK} citation note`, `${LEAK_MARK} citation excerpt`],
} as const;

export type PrivateItem = keyof typeof ITEM_MARKS;

/** The public guide page whose text links each private record (`realistic-seed.ts`). */
export const GUIDE_SLUG = "invented-guide";

export type Certainty = "CONFIRMED" | "PROBABLE" | "POSSIBLE";
export type Status = "TOOK_PLACE" | "CANCELED" | "SPURIOUS" | "UNKNOWN";

export interface PlannedPlace { slug: string; name: string; kind: "country" | "region" | "city" | "hall"; parent: number | null; isPublic: boolean }
export interface PlannedBand { slug: string; name: string; isHunterBand: boolean; isPublic: boolean }
export interface PlannedPerson { slug: string; name: string; email: string | null; isPublic: boolean }
export interface PlannedWork { slug: string; title: string; isPublic: boolean }
export interface PlannedShow {
  slug: string;
  year: number | null;
  month: number | null;
  day: number | null;
  orderOnDate: number | null;
  status: Status;
  dateCertainty: Certainty;
  place: number | null;
  band: number;
  isPublic: boolean;
  legacy: string;
}
export interface PlannedSet { show: number; position: number; kind: "set" | "soundcheck"; isPublic: boolean }
export interface PlannedSegment {
  set: number;
  sortKey: string;
  work: number | null;
  extent: "COMPLETE" | "PARTIAL" | "FRAGMENT" | "ABORTED";
  joins: boolean;
  delivery: "SUNG" | "SPOKEN" | "RECORDING_PLAYED" | null;
  isPublic: boolean;
  wordsAsHeard: string | null;
}
export interface PlannedNote { show: number; body: string; isPublic: boolean }
export interface PlannedMember { band: number; person: number }

export interface ArchivePlan {
  places: PlannedPlace[];
  bands: PlannedBand[];
  people: PlannedPerson[];
  works: PlannedWork[];
  shows: PlannedShow[];
  sets: PlannedSet[];
  segments: PlannedSegment[];
  notes: PlannedNote[];
  members: PlannedMember[];
}

/** A small fixed-seed random generator (mulberry32). */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Alma", "Boris", "Cleo", "Dara", "Emil", "Fenn", "Gita", "Hugo", "Iris", "Joss", "Kemal", "Lena", "Milo", "Nora", "Otis", "Pia", "Quin", "Rhea", "Sven", "Tess"];
const LAST = ["Ashby", "Brandt", "Corliss", "Dunmore", "Ellery", "Fairley", "Garrow", "Hollis", "Ingram", "Jessup", "Kerrigan", "Lowry", "Marsh"];
const WORD_A = ["Silver", "Quiet", "Burning", "Hollow", "Winter", "Paper", "Rusty", "Gentle", "Crooked", "Distant", "Velvet", "Lonely"];
const WORD_B = ["River", "Lantern", "Harbor", "Orchard", "Highway", "Window", "Garden", "Thunder", "Carnival", "Meadow", "Station", "Anthem"];
const PLACE_WORD = ["Maple", "Cedar", "Granite", "Willow", "Harbor", "Summit", "Prairie", "Lakeside", "Foxglove", "Bramble"];

const pad = (n: number, width = 4) => String(n).padStart(width, "0");

function planPlaces(rand: () => number): PlannedPlace[] {
  const places: PlannedPlace[] = [{ slug: "land-of-test", name: "Land of Test", kind: "country", parent: null, isPublic: true }];
  for (let r = 0; r < 5; r++) places.push({ slug: `region-${r}`, name: `${PLACE_WORD[r]} Region`, kind: "region", parent: 0, isPublic: true });
  // The last city is private, with public venues inside it.
  for (let c = 0; c < 25; c++) {
    const isPublic = c !== 24;
    places.push({ slug: isPublic ? `city-${c}` : `${LEAK_MARK}-city`, name: isPublic ? `${PLACE_WORD[c % 10]}ville ${c}` : `Zzleak Private City`, kind: "city", parent: 1 + (c % 5), isPublic });
  }
  for (let v = 0; v < 80; v++) {
    const city = 6 + Math.floor(rand() * 25);
    const isPublic = v % 20 !== 19;
    places.push({
      slug: isPublic ? `venue-${v}` : `${LEAK_MARK}-venue-${v}`,
      name: isPublic ? `The ${PLACE_WORD[v % 10]} ${WORD_B[v % 12]} ${v}` : `Zzleak Private Venue ${v}`,
      kind: "hall",
      parent: city,
      isPublic,
    });
  }
  return places;
}

function planShows(rand: () => number, places: PlannedPlace[], bandCount: number): PlannedShow[] {
  const venues = places.map((p, i) => (p.kind === "hall" ? i : -1)).filter((i) => i >= 0);
  const shows: PlannedShow[] = [];
  for (let i = 0; i < 850; i++) {
    const year = 1975 + Math.floor((i / 850) * 22);
    // One show in 30 has only a year, one in 25 only a month. Every 40th show repeats the
    // previous show's date: two shows on one date.
    const yearOnly = i % 30 === 7;
    const monthOnly = i % 25 === 11;
    const twin = i % 40 === 20 ? shows[i - 1] : null;
    const month = yearOnly ? null : twin ? twin.month : 1 + Math.floor(rand() * 12);
    const day = yearOnly || monthOnly ? null : twin ? twin.day : 1 + Math.floor(rand() * 28);
    const isPublic = i % 43 !== 5;
    const status: Status = i % 25 === 3 ? "CANCELED" : i % 33 === 4 ? "SPURIOUS" : i % 50 === 9 ? "UNKNOWN" : "TOOK_PLACE";
    const slugDate = [year, month, day].filter((n) => n !== null).map((n) => pad(n!, 2)).join("-");
    shows.push({
      slug: isPublic ? `${slugDate}-${pad(i, 3)}` : `${LEAK_MARK}-show-${i}`,
      year,
      month,
      day,
      orderOnDate: twin ? 2 : i % 40 === 19 ? 1 : null,
      status,
      dateCertainty: i % 31 === 2 ? "PROBABLE" : "CONFIRMED",
      place: i % 17 === 0 ? null : venues[Math.floor(rand() * venues.length)],
      band: Math.floor(rand() * bandCount),
      isPublic,
      legacy: `${LEAK_MARK} old note ${i}`,
    });
  }
  return shows;
}

/** A work chosen with a skew: a few songs are played far more than the rest. */
const pickWork = (rand: () => number, count: number) => Math.min(count - 1, Math.floor(count * rand() ** 2.2));

function planSegments(rand: () => number, shows: PlannedShow[], workCount: number): { sets: PlannedSet[]; segments: PlannedSegment[] } {
  const sets: PlannedSet[] = [];
  const segments: PlannedSegment[] = [];
  shows.forEach((show, showIndex) => {
    if (show.status === "CANCELED" && showIndex % 2 === 0) return; // many canceled shows have no setlist
    const kinds: PlannedSet["kind"][] = showIndex % 40 === 1 ? ["soundcheck", "set", "set"] : ["set", "set"];
    kinds.forEach((kind, position) => {
      // A private second set in every 60th show.
      const isPublic = !(showIndex % 60 === 13 && position === kinds.length - 1);
      const setIndex = sets.push({ show: showIndex, position: position + 1, kind, isPublic }) - 1;
      const length = kind === "soundcheck" ? 3 : 5 + Math.floor(rand() * 3);
      let key = 0;
      const add = (over: Partial<PlannedSegment>): number => {
        key += 1;
        return segments.push({
          set: setIndex, sortKey: pad(key), work: pickWork(rand, workCount), extent: "COMPLETE", joins: false, delivery: null,
          isPublic: true, wordsAsHeard: null, ...over,
        }) - 1;
      };
      for (let n = 0; n < length; n++) {
        const serial = segments.length;
        if (showIndex % 20 === 4 && position === 0 && n === 1) {
          // A woven run: one work, another, then the first again, joined by "runs into".
          const a = pickWork(rand, workCount);
          const b = (a + 1) % workCount;
          add({ work: a, joins: true });
          add({ work: b, joins: true });
          add({ work: a });
          n += 2;
        } else if (serial % 60 === 0) {
          // Three plain segments in a row (there are no containers, item 148); the first is private every other time.
          add({ work: pickWork(rand, workCount), isPublic: serial % 120 !== 0 });
          add({});
          add({});
        } else if (serial % 29 === 0) add({ work: null, delivery: "SPOKEN" }); // stage talk
        else if (serial % 31 === 0) add({ delivery: "SPOKEN" }); // a work recited
        else if (serial % 97 === 0) add({ work: null, delivery: "RECORDING_PLAYED" });
        else if (serial % 23 === 0) add({ extent: "FRAGMENT" });
        else if (serial % 41 === 0) add({ extent: "ABORTED" });
        else if (serial % 53 === 0) add({ extent: "PARTIAL" });
        else if (serial % 101 === 0) add({ isPublic: false });
        else add({ joins: serial % 7 === 0, wordsAsHeard: serial % 19 === 0 ? `${LEAK_MARK} words ${serial}` : null });
      }
    });
  });
  return { sets, segments };
}

export function planArchive(): ArchivePlan {
  const rand = random(20261203);
  const places = planPlaces(rand);
  const bands: PlannedBand[] = Array.from({ length: 12 }, (_, i) =>
    i === 11
      ? { slug: `${LEAK_MARK}-band`, name: "Zzleak Private Band", isHunterBand: false, isPublic: false }
      : { slug: `band-${i}`, name: `The ${WORD_A[i]} ${WORD_B[(i * 5) % 12]}s`, isHunterBand: i < 6, isPublic: true },
  );
  const people: PlannedPerson[] = Array.from({ length: 250 }, (_, i) => {
    const isPublic = i % 31 !== 30;
    const name = `${FIRST[i % 20]} ${LAST[(i * 3) % 13]} ${i}`;
    return {
      slug: isPublic ? `person-${i}` : `${LEAK_MARK}-person-${i}`,
      name: isPublic ? name : `Zzleak ${name}`,
      email: i % 3 === 0 ? `${LEAK_MARK}-${i}@example.test` : null,
      isPublic,
    };
  });
  const works: PlannedWork[] = Array.from({ length: 450 }, (_, i) => {
    const isPublic = i % 23 !== 22;
    return {
      slug: isPublic ? `work-${i}` : `${LEAK_MARK}-work-${i}`,
      title: isPublic ? `${WORD_A[i % 12]} ${WORD_B[(i * 7) % 12]} ${i}` : `Zzleak Private Work ${i}`,
      isPublic,
    };
  });
  const shows = planShows(rand, places, bands.length);
  const { sets, segments } = planSegments(rand, shows, works.length);
  const notes: PlannedNote[] = shows.flatMap((show, i) => (i % 9 === 0 ? [{ show: i, body: `${LEAK_MARK} private note ${i}`, isPublic: false }] : []));
  const members: PlannedMember[] = bands.flatMap((_, band) => Array.from({ length: 4 }, (_, k) => ({ band, person: (band * 4 + k * 17) % people.length })));
  // The first band, which is public, also has a private member: a public band page must not list the person.
  members.push({ band: 0, person: people.findIndex((p) => !p.isPublic) });
  return { places, bands, people, works, shows, sets, segments, notes, members };
}

/**
 * The indexes of every private set and every private segment. A set is private when it or its show
 * is. A segment is private when it or its set is private. A private set or segment has no marker in its text,
 * so the leak test looks for its ID.
 */
export function privateIndexes(plan: ArchivePlan): { sets: number[]; segments: number[] } {
  const privateSet = plan.sets.map((set) => !set.isPublic || !plan.shows[set.show].isPublic);
  const privateSegment: boolean[] = [];
  plan.segments.forEach((segment, i) => {
    privateSegment[i] = !segment.isPublic || privateSet[segment.set];
  });
  const indexes = (flags: boolean[]) => flags.flatMap((flag, i) => (flag ? [i] : []));
  return { sets: indexes(privateSet), segments: indexes(privateSegment) };
}

/** The entries of a count map for the usable indexes, the largest count first. */
function ranked(map: Map<number, number>, usable: (index: number) => boolean): [number, number][] {
  return [...map.entries()].filter(([index]) => usable(index)).sort((a, b) => b[1] - a[1]);
}

/** Each public show with its number of segments, the largest first. */
export function rankedShows(plan: ArchivePlan): [number, number][] {
  const perShow = new Map<number, number>();
  for (const segment of plan.segments) {
    const show = plan.sets[segment.set].show;
    perShow.set(show, (perShow.get(show) ?? 0) + 1);
  }
  return ranked(perShow, (i) => plan.shows[i].isPublic);
}

/** Each public work with its number of segments, the most played first. */
export function rankedWorks(plan: ArchivePlan): [number, number][] {
  const perWork = new Map<number, number>();
  for (const segment of plan.segments) if (segment.work !== null) perWork.set(segment.work, (perWork.get(segment.work) ?? 0) + 1);
  return ranked(perWork, (i) => plan.works[i].isPublic);
}

/**
 * How many times the song page counts a work: once per show that took place with a counted segment
 * (complete or partial, not a recording played, not in a soundcheck). With `publicOnly`, a private
 * segment does not count. The rules are the ones of `src/lib/data/counting/where.ts`, for the cases
 * this plan holds (every work is a song; every show is a public performance, which counts; no
 * absence of Hunter).
 */
export function countedPlays(plan: ArchivePlan, work: number, publicOnly: boolean): number {
  const hidden = new Set(publicOnly ? privateIndexes(plan).segments : []);
  const shows = new Set<number>();
  plan.segments.forEach((segment, i) => {
    if (segment.work !== work || hidden.has(i)) return;
    if (plan.shows[plan.sets[segment.set].show].status !== "TOOK_PLACE") return;
    if (segment.extent !== "COMPLETE" && segment.extent !== "PARTIAL") return;
    if (segment.delivery === "RECORDING_PLAYED" || plan.sets[segment.set].kind === "soundcheck") return;
    shows.add(plan.sets[segment.set].show);
  });
  return shows.size;
}

/** The most played public work whose count changes when its private segments are left out. */
export function workWithPrivateSegments(plan: ArchivePlan): number {
  let best = -1;
  let bestCount = -1;
  plan.works.forEach((work, i) => {
    if (!work.isPublic) return;
    const publicCount = countedPlays(plan, i, true);
    if (publicCount > bestCount && countedPlays(plan, i, false) !== publicCount) [best, bestCount] = [i, publicCount];
  });
  return best;
}
