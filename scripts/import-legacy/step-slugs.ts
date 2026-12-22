import { addressOf } from "../../src/lib/data/addresses/paths.ts";
import { showPlaceFacts, type PlaceStep } from "../../src/lib/data/addresses/show-place.ts";
import { baseSlug, planTies, slugFor, type ShowSlugFacts, type ShowTie, type SlugFacts, type SlugKind } from "../../src/lib/data/addresses/slugs.ts";
import { orderedShowIds } from "../../src/lib/data/order/show-order.ts";
import { ALBUM_KIND } from "../../src/lib/data/sources/album.ts";
import type { Ctx } from "./context.ts";

// HSA-299: every record with a page gets a slug, by the save's rule.
// Show slugs are all set by the rule, so the old forms (`-interview`, `-spurious`, `-1`,
// `-unknown`) go. Every old slug is already in the addresses (`/event/…`, `/shows/…`, `/venue/…`),
// pointing at its record, so it forwards in one hop. Other records keep the old slug they have.

interface Pending {
  id: number;
  slug: string | null;
  facts: SlugFacts;
}

/** Who holds each old path: the first row for a path wins, as when the addresses are written. */
function addressOwners(ctx: Ctx): Map<string, number> {
  const owners = new Map<string, number>();
  for (const address of ctx.addresses) if (!owners.has(address.path)) owners.set(address.path, address.entityId);
  return owners;
}

/**
 * The slug of each record, in the order given. `held` holds the slugs records already have; a
 * new slug is added to it. A slug is free when no other record holds it and no other record has
 * it as an old path.
 */
async function assign(kind: SlugKind, records: Pending[], held: Map<string, number>, owners: Map<string, number>): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  for (const record of records) {
    const isTaken = (slug: string) => {
      const holder = held.get(slug);
      const owner = owners.get(addressOf(kind, slug) as string);
      return (holder !== undefined && holder !== record.id) || (owner !== undefined && owner !== record.id);
    };
    const slug = await slugFor(record.facts, isTaken);
    if (slug === null) continue;
    held.set(slug, record.id);
    out.set(record.id, slug);
  }
  return out;
}

/** Shows: every slug by the rule, in the one show order, so the earlier show gets the plainer slug. */
async function showSlugs(ctx: Ctx, owners: Map<string, number>): Promise<void> {
  const rows = await ctx.db.show.findMany({
    select: { id: true, slug: true, legacyId: true, dateYear: true, dateMonth: true, dateDay: true, timeLabel: true, placeId: true, band: { select: { slug: true, name: true } } },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  const places = new Map((await ctx.db.place.findMany({ select: { id: true, slug: true, parentId: true, placeKind: { select: { name: true } }, names: { orderBy: { position: "desc" }, take: 1, select: { name: true } } } })).map((place) => [place.id, { slug: place.slug, name: place.names[0]?.name ?? null, parentId: place.parentId, kind: place.placeKind?.name ?? null } satisfies PlaceStep]));
  const ties = new Map<number, ShowTie>();
  const ordered = await orderedShowIds(ctx.db);
  const records: Pending[] = [];
  for (const id of ordered) {
    const { slug, band, placeId, dateYear, dateMonth, dateDay, timeLabel } = byId.get(id) as (typeof rows)[number];
    const bandKey = band?.slug ?? band?.name ?? null;
    const place = await showPlaceFacts(placeId, (placeOf) => places.get(placeOf));
    ties.set(id, { band: bandKey, ...place });
    records.push({ id, slug, facts: { kind: "Show" as const, dateYear, dateMonth, dateDay, timeLabel, band: bandKey, ...place } });
  }
  // Shows with the same base slug are set together: the import order never decides a tie.
  const groups = new Map<string, Pending[]>();
  for (const record of records) {
    const base = baseSlug(record.facts) as string;
    groups.set(base, [...(groups.get(base) ?? []), record]);
  }
  const held = new Map<string, number>();
  const slugs = new Map<number, string>();
  for (const [base, members] of groups) {
    const planned = planTies(base, members.map((record) => ({ id: record.id, facts: record.facts as ShowSlugFacts })));
    const group = new Set(members.map((record) => record.id));
    for (const record of members) {
      // Taken: another show holds it, or another show outside the group has it as an old address.
      // A show of the group may take the slug that an old address of a group member holds.
      const isTaken = (slug: string) => {
        const holder = held.get(slug);
        const owner = owners.get(addressOf("Show", slug) as string);
        return (holder !== undefined && holder !== record.id) || (owner !== undefined && owner !== record.id && !group.has(owner));
      };
      const wanted = planned.get(record.id) as string;
      const holderOf = (slug: string) => {
        const holder = held.get(slug) ?? owners.get(addressOf("Show", slug) as string);
        return holder === undefined ? undefined : ties.get(holder);
      };
      const slug = isTaken(wanted) ? ((await slugFor(record.facts, isTaken, holderOf)) as string) : wanted;
      held.set(slug, record.id);
      slugs.set(record.id, slug);
    }
  }
  const changed = records.filter((record) => slugs.has(record.id) && slugs.get(record.id) !== record.slug);
  // Clear first, so two shows can swap slugs without a clash on the unique index.
  await ctx.db.show.updateMany({ where: { id: { in: changed.map((record) => record.id) } }, data: { slug: null } });
  for (const record of changed) {
    const slug = slugs.get(record.id) as string;
    await ctx.db.show.update({ where: { id: record.id }, data: { slug } });
    const legacyId = byId.get(record.id)?.legacyId ?? `show ${record.id}`;
    ctx.line(record.slug === null ? "Show slugs made by the rule" : "Show slugs rewritten to the rule", `${legacyId}: ${record.slug ?? "(none)"} → ${slug}`);
  }
  ctx.line("Slugs by the rule", `shows: ${changed.length} of ${records.length} set or rewritten`);
}

/** Records with no slug, by kind: the name their slug follows. A place reads its latest name. */
async function nameless(ctx: Ctx): Promise<Array<{ kind: Exclude<SlugKind, "Show">; rows: Array<{ id: number; slug: string | null; name: string | null }> }>> {
  const select = { id: true, slug: true } as const;
  const places = await ctx.db.place.findMany({ select: { ...select, names: { orderBy: { position: "desc" }, take: 1, select: { name: true } } } });
  const works = await ctx.db.work.findMany({ select: { ...select, title: true } });
  // Of the sources, only an album has a page, so only an album gets a slug (item 208).
  const sources = await ctx.db.source.findMany({ where: { sourceKind: { name: ALBUM_KIND } }, select: { ...select, title: true } });
  return [
    // The import gives a place's names the place's own flag, so the latest name is also the latest public one.
    { kind: "Place", rows: places.map((p) => ({ id: p.id, slug: p.slug, name: p.names[0]?.name ?? null })) },
    { kind: "Person", rows: await ctx.db.person.findMany({ select: { ...select, name: true } }) },
    // A band's slug follows its display name when it has one, else its name.
    { kind: "Band", rows: (await ctx.db.band.findMany({ select: { ...select, name: true, displayName: true } })).map((b) => ({ id: b.id, slug: b.slug, name: b.displayName?.trim() || b.name })) },
    { kind: "Work", rows: works.map((w) => ({ id: w.id, slug: w.slug, name: w.title })) },
    { kind: "Source", rows: sources.map((s) => ({ id: s.id, slug: s.slug, name: s.title })) },
  ];
}

const DELEGATE = { Place: "place", Person: "person", Band: "band", Work: "work", Source: "source" } as const;

/** Every record with a page and no slug gets one from its name; the slugs it has stay. */
async function fillSlugs(ctx: Ctx, owners: Map<string, number>): Promise<void> {
  for (const { kind, rows } of await nameless(ctx)) {
    const held = new Map(rows.flatMap((row) => (row.slug === null ? [] : [[row.slug, row.id] as const])));
    const missing = rows.filter((row) => row.slug === null).sort((a, b) => a.id - b.id);
    const slugs = await assign(kind, missing.map((row) => ({ id: row.id, slug: null, facts: { kind, name: row.name } })), held, owners);
    const delegate = ctx.db[DELEGATE[kind]] as unknown as { update(args: object): Promise<unknown> };
    for (const [id, slug] of slugs) await delegate.update({ where: { id }, data: { slug } });
    for (const row of missing.filter((one) => !slugs.has(one.id))) ctx.line("Records left with no slug (no name)", `${kind} ${row.id}`);
    ctx.line("Slugs by the rule", `${kind.toLowerCase()}: ${slugs.size} filled`);
  }
}

/** Step 7a: the slugs. Run it after every record exists and before the addresses are written. */
export async function importSlugs(ctx: Ctx): Promise<void> {
  // HSA-297: extra old addresses from the reviewed list. They go first, so they win a clash.
  const extra: Ctx["addresses"] = [];
  for (const [path, oldEvent] of ctx.settings.nameFixes.oldAddresses) {
    const entityId = ctx.showByEvent.get(oldEvent);
    if (entityId === undefined) continue;
    ctx.useFix("OLD_ADDRESSES", path);
    extra.push({ path, entityId, slug: null });
    ctx.line("Old addresses added (reviewed list)", `${path} → events:${oldEvent}`);
  }
  ctx.addresses.unshift(...extra);
  const owners = addressOwners(ctx);
  // Bands first: a show's slug may need its band's slug as a tie-breaker.
  await fillSlugs(ctx, owners);
  await showSlugs(ctx, owners);
}
