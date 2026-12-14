import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { PERSON_ROLES, type PersonRole } from "@/lib/people/roles";

/**
 * A person's roles (HSA-532), from the person's links, public or not: the admin people list's Roles
 * column and its role chip. One table gives both, so the column and the chip agree.
 * - musician: a lineup entry (a member or a guest) or an act on a bill;
 * - singer: a vocal entry; writer: a credit on a work; author: a creator of a source;
 * - taper: a recording taped; contributor: a citation contributed.
 */
const ROLE_LINKS = {
  musician: ["lineup", "billEntries"],
  singer: ["vocals"],
  writer: ["credits"],
  author: ["sourceCreators"],
  taper: ["recordingsTaped"],
  contributor: ["citationsContributed"],
} as const satisfies Record<PersonRole, readonly (keyof Prisma.PersonCountOutputType)[]>;

type RoleLink = (typeof ROLE_LINKS)[PersonRole][number];

const LINKS = [...new Set(Object.values(ROLE_LINKS).flat())] as RoleLink[];

/** The people with this role: a `where` for the list's one query. */
export function personRoleWhere(role: PersonRole): Prisma.PersonWhereInput {
  return { OR: ROLE_LINKS[role].map((link) => ({ [link]: { some: {} } })) };
}

/** The roles of each of these people, in the order of `PERSON_ROLES`. One query. */
export async function personRoles(db: PrismaClient, ids: readonly number[]): Promise<Map<number, PersonRole[]>> {
  if (ids.length === 0) return new Map();
  const select = Object.fromEntries(LINKS.map((link) => [link, true])) as Record<RoleLink, true>;
  const rows = await db.person.findMany({ where: { id: { in: [...ids] } }, select: { id: true, _count: { select: select } } });
  return new Map(rows.map((row) => [row.id, PERSON_ROLES.filter((role) => ROLE_LINKS[role].some((link) => row._count[link] > 0))]));
}
