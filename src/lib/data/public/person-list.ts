import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { holdsName } from "@/lib/data/search/fold";
import { compareNames } from "@/lib/order/names";
import { appearancesOf, showsByBand, type LineupFact } from "@/lib/people/appearances";
import { pagePersonRows, personSortName, type SortablePerson } from "@/lib/people/person-list";
import type { PersonListQuery } from "@/lib/validation/people-list";
import { loadAllBands } from "./band-queries";
import type { PublicPersonList } from "./band-types";
import { bandLink, uniqueInOrder } from "./person";
import { loadAllPeople, loadCountedShowFacts, loadCreditedPersonIds, loadLineupFacts, loadVocalPersonIds } from "./person-queries";

/**
 * The people list (A5.3): every person with a page (`personPageWhere`, HSA-633) and a counted show, a vocal entry at one, or a credit, with
 * instruments, bands and the number of shows played. Robert Hunter is in it like anyone else: his
 * shows come from the same lineup rule. Six queries, whatever the number of people. The search matches the name, the
 * instruments and the bands, folded (no case, accents or punctuation). The sort and the page run
 * in code: the name sort uses the last name, which no column folds.
 * "Musicians" are the people with a lineup entry or a default instrument; "all" adds the rest.
 */
export async function listPublicPeople(query: PersonListQuery, db: PrismaClient = getPrisma()): Promise<PublicPersonList> {
  const [people, entries, shows, allBands, credited, vocal] = await Promise.all([
    loadAllPeople(db),
    loadLineupFacts(db, null),
    loadCountedShowFacts(db),
    loadAllBands(db),
    loadCreditedPersonIds(db),
    loadVocalPersonIds(db),
  ]);
  const bands = new Map(allBands.map((band) => [band.id, band]));
  const byPerson = new Map<number, LineupFact[]>();
  for (const entry of entries) byPerson.set(entry.personId, [...(byPerson.get(entry.personId) ?? []), entry]);
  const byBand = showsByBand(shows);
  const counted = new Set(shows.map((show) => show.id));
  const rows = people.flatMap((person): SortablePerson[] => {
    if (person.slug === null) return [];
    const own = byPerson.get(person.id) ?? [];
    const instruments = uniqueInOrder([...person.defaultInstruments.map((row) => row.instrument.displayName), ...own.flatMap((entry) => entry.instruments)]);
    if (query.who === "musicians" && own.length === 0 && instruments.length === 0) return [];
    const appearances = appearancesOf(own, byBand, counted);
    // A person with no counted show, no vocal entry at one and no credit has nothing to list. The
    // list is narrower than the page rule on purpose: a row counts shows with Hunter, so a person
    // whose page holds only a bill place (the bands list's acts), a default singer row, a
    // reference or page text has a page but no row.
    if (appearances.length === 0 && !credited.has(person.id) && !vocal.has(person.id)) return [];
    const bandIds = [...new Set([...own, ...appearances].flatMap((row) => (row.bandId === null ? [] : [row.bandId])))];
    const named = bandIds.flatMap((id) => bandLink(bands.get(id)) ?? []).sort((a, b) => compareNames(a.name, b.name));
    if (!holdsName([person.name, ...instruments, ...named.map((band) => band.name)], query.q)) return [];
    return [
      {
        id: person.id,
        slug: person.slug,
        name: person.name,
        instruments,
        bands: named,
        shows: appearances.length,
        sortName: personSortName(person.name, person.firstName, person.lastName),
      },
    ];
  });
  return pagePersonRows(rows, query);
}
