import type { PrismaClient } from "@/generated/prisma/client";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { personPageWhere } from "@/lib/data/visibility/person-page";
import { allOf } from "@/lib/data/visibility/where";
import { instrumentChoices } from "@/lib/data/records/instruments";
import { readPanel } from "@/lib/data/records/panel";
import { publicHref } from "@/lib/record-links";
import { getPrisma } from "@/lib/db";
import { publicDate } from "@/lib/data/wording/dates";
import { isHunterKey } from "@/lib/people/hunter";
import type { PersonEditData } from "@/lib/people/edit-types";
import { lineGroup, personKindLine, roleLine } from "@/lib/people/role-groups";
import { hasPageText } from "@/lib/data/text/page-text";
import { personRoleGroups } from "./role-groups";

/**
 * Everything the person editor shows, with the `rev` of each row it may change. A fixed number
 * of queries, none per row. The shared panel is read by `readPanel`.
 */

function readPerson(db: PrismaClient, id: number) {
  return db.person.findUnique({
    where: { id },
    include: {
      entity: { select: PANEL_ENTITY_SELECT },
      defaultInstruments: { orderBy: { id: "asc" } },
      lineup: { where: { bandId: { not: null } }, orderBy: { id: "asc" }, include: { band: { select: { id: true, name: true } } } },
      sourceCreators: { orderBy: { id: "asc" }, include: { source: { select: { title: true, key: true } } } },
      _count: { select: { lineup: true, credits: true, defaultSinging: true, vocals: true, billEntries: true } },
    },
  });
}

type Person = NonNullable<Awaited<ReturnType<typeof readPerson>>>;

/** Where the person appears, by kind, as lines. Counts only; the lists are on the other pages. */
function appearanceLines(person: Person): string[] {
  const entries = person._count.lineup - person.lineup.length;
  const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  return [
    `Lineup entries on shows, sets and segments: ${entries}`,
    `Credits on works: ${count(person._count.credits, "credit")}`,
    `Default singer of ${count(person._count.defaultSinging, "work")}`,
    `Vocal entries on segments: ${person._count.vocals}`,
    `Bill entries: ${person._count.billEntries}`,
  ];
}

/** The stored person for the editor, or null when there is none. */
export async function getPersonEditData(id: number, db: PrismaClient = getPrisma()): Promise<PersonEditData | null> {
  const person = await readPerson(db, id);
  if (!person) return null;
  const [panel, instruments, groups, hasPage] = await Promise.all([
    readPanel(db, id, "person"),
    instrumentChoices(db),
    personRoleGroups(db, id),
    // The admin links the public page only when it exists (HSA-633): a person who only taped has none.
    db.person.count({ where: allOf(personPageWhere(), { id }) }).then((n) => n > 0),
  ]);
  const roleGroups = groups ?? [];
  return {
    ...panel.data,
    id: person.id,
    rev: person.rev,
    name: person.name,
    isHunter: isHunterKey(person.key),
    draft: {
      ...panel.draft,
      fields: {
        name: person.name,
        firstName: person.firstName ?? "",
        lastName: person.lastName ?? "",
        key: person.key,
        slug: person.slug ?? "",
        email: person.email ?? "",
        ...panelFieldsOf(person.entity),
      },
      otherNames: person.otherNames,
      instruments: person.defaultInstruments.map((row) => ({ instrumentId: row.instrumentId, id: row.id })),
    },
    instrumentChoices: instruments,
    roles: { kind: personKindLine(roleGroups), line: roleLine(lineGroup(roleGroups), hasPageText(person.entity.pageText)), groups: roleGroups },
    publicHref: hasPage ? publicHref("Person", person.slug) : null,
    bands: person.lineup.map((entry) => ({ bandId: entry.band?.id as number, line: `${entry.band?.name}, ${publicDate(entry).text}` })),
    appearances: appearanceLines(person),
    creditedIn: person.sourceCreators.map((c) => `${c.source.title ?? c.source.key} (${c.creatorType.toLowerCase().replaceAll("_", " ")}, as "${c.name}")`),
  };
}
