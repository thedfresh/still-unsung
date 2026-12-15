import type { PrismaClient } from "@/generated/prisma/client";
import { namesOf } from "@/lib/data/compound/record-uses";
import { CITED_KIND_TITLES, citedFactWords, citedKindTitle, sourceCardKind, sourceCardLine } from "@/lib/data/wording/citations";
import { sortByName } from "@/lib/order/names";
import { foundGroup, type CardGroup, type CardRow, type ListCardFacts } from "@/lib/records/list-card";
import { sourceCitationCounts } from "./cited";

/**
 * A source's list card (HSA-537): the kind line ("Source · book"), the line under the name ("Cited
 * for 3 facts · no text yet") and "Facts it supports": one row per citation that uses the source,
 * public or not, in groups by the kind of record it is on. A row names the record as the delete
 * review and the mentions name it (`namesOf`), with its admin page. The count is the sources
 * list's "Facts cited" (`sourceCitationCounts`). Three queries, whatever the count.
 */

const KIND_ORDER = Object.keys(CITED_KIND_TITLES);
const orderOf = (kind: string) => (KIND_ORDER.includes(kind) ? KIND_ORDER.indexOf(kind) : KIND_ORDER.length);

/** The facts the source supports, by record kind, in the kinds' order; each group's rows by the record's name. */
export async function sourceFactGroups(db: PrismaClient, sourceId: number): Promise<CardGroup[]> {
  const citations = await db.citation.findMany({ where: { sourceId }, orderBy: { id: "asc" }, select: { id: true, aspect: true, entityId: true, entity: { select: { kind: true } } } });
  const names = await namesOf(db, citations.map((citation) => citation.entityId));
  const byKind = new Map<string, CardRow[]>();
  for (const citation of citations) {
    const named = names.get(citation.entityId);
    const row: CardRow = { key: `fact-${citation.id}`, label: named?.name ?? citedKindTitle(citation.entity.kind), detail: citedFactWords(citation.aspect), href: named?.href ?? null };
    byKind.set(citation.entity.kind, [...(byKind.get(citation.entity.kind) ?? []), row]);
  }
  return [...byKind]
    .sort(([a], [b]) => orderOf(a) - orderOf(b))
    .map(([kind, rows]) => ({ key: kind.toLowerCase(), title: citedKindTitle(kind), ...foundGroup(sortByName(rows, (row) => row.label)) }));
}

/** The list card of one source: `kind` is the source kind's name, `hasText` whether its private text is written. */
export async function sourceCard(db: PrismaClient, source: { id: number; kind: string | null; linked: boolean; hasText: boolean }): Promise<ListCardFacts> {
  const [groups, counts] = await Promise.all([sourceFactGroups(db, source.id), sourceCitationCounts(db, [source.id])]);
  return { kind: sourceCardKind(source.kind, source.linked), line: sourceCardLine(counts.get(source.id) ?? 0, source.hasText), groups };
}
