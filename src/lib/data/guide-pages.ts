import { cache } from "react";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { IMPORT_RULES_SLUG } from "@/lib/import-rules";
import { CHANGES_PAGE_SIZE } from "@/lib/data/changes/list";
import { visibleWhere } from "@/lib/data/visibility";
import { sortByName } from "@/lib/order/names";
import { pathFor } from "@/lib/data/addresses/paths";
import { PANEL_ENTITY_SELECT, publicMarkOf } from "@/lib/data/visibility/filters";
import type { GuidePageEditData } from "@/lib/guide-pages/edits";

/**
 * The agent import rules: the body and the `rev` to cite in an update. Read on every call, never
 * cached, so an edit takes effect at once. This is the agent read path: it ignores the public mark.
 */
export async function getImportRules(): Promise<{ title: string; body: string; rev: number }> {
  const page = await getPrisma().guidePage.findUnique({
    where: { slug: IMPORT_RULES_SLUG },
    select: { title: true, body: true, rev: true },
  });
  if (!page) throw new AppError("not_found", "The import rules page does not exist yet. Ask the user to create it.");
  return page;
}

/**
 * A guide page for the public site, by slug: its title and its text (`body`, Markdown with
 * wikilinks). A page whose entity is private is never returned: it reads as missing. Every public
 * read of a guide page goes through this function. It reads once per request, so the metadata and
 * the page share one read.
 */
export const getPublicGuidePage = cache(async (slug: string) => {
  return getPrisma().guidePage.findFirst({
    where: { slug, ...visibleWhere("guidePage") },
    select: { id: true, title: true, body: true, slug: true, updatedAt: true },
  });
});

/** Public guide pages for the site map and for search. Private pages are left out. */
export async function listPublicGuidePages() {
  const pages = await getPrisma().guidePage.findMany({
    where: visibleWhere("guidePage"),
    select: { id: true, title: true, slug: true },
  });
  return sortByName(pages, (page) => page.title);
}

/** One row of the admin list of guide pages (HSA-629). */
export interface GuidePageRow {
  id: number;
  title: string;
  slug: string;
  /** True when readers see the page, by the visibility module's rule. */
  shown: boolean;
}

/** The IDs of these guide pages that the public site shows, by the visibility module's rule. */
async function publicGuidePageIds(ids: number[]): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const rows = await getPrisma().guidePage.findMany({ where: { id: { in: ids }, ...visibleWhere("guidePage") }, select: { id: true } });
  return new Set(rows.map((row) => row.id));
}

/** Every guide page for the admin list, public or not, by title. Two queries. Only an admin page may call it. */
export async function listGuidePagesForAdmin(): Promise<GuidePageRow[]> {
  const pages = await getPrisma().guidePage.findMany({ select: { id: true, title: true, slug: true } });
  const shown = await publicGuidePageIds(pages.map((page) => page.id));
  return sortByName(
    pages.map((page) => ({ ...page, shown: shown.has(page.id) })),
    (page) => page.title,
  );
}

/** True when a guide page has this ID: the proxy's 404 check of the editor's address. */
export async function guidePageExists(id: number): Promise<boolean> {
  return (await getPrisma().guidePage.count({ where: { id } })) > 0;
}

/**
 * One guide page for its admin editor, with its `rev`; null when none has this ID. The public
 * switch shows the entity's own mark (`publicMarkOf`), the field the save writes.
 */
export async function getGuidePageEditData(id: number): Promise<GuidePageEditData | null> {
  const page = await getPrisma().guidePage.findUnique({
    where: { id },
    select: { id: true, title: true, body: true, slug: true, rev: true, entity: { select: PANEL_ENTITY_SELECT } },
  });
  if (!page) return null;
  return {
    id: page.id,
    rev: page.rev,
    slug: page.slug,
    rulesPage: page.slug === IMPORT_RULES_SLUG,
    publicHref: page.slug === IMPORT_RULES_SLUG ? null : pathFor("GuidePage", page.slug),
    draft: { title: page.title, body: page.body, publicMark: publicMarkOf(page.entity) },
  };
}

export interface ImportRulesView {
  /** The guide page's ID: its editor's address. */
  id: number;
  title: string;
  body: string;
  rev: number;
  updatedAt: Date;
  /** The applied change that made the last edit: its ID and the page of the Changes log that lists it. */
  lastChange: { id: number; page: number } | null;
}

/**
 * The import rules for the admin page: the same body an agent receives, with the version, the
 * time of the last change and the change behind it. It ignores the public mark. Only an admin
 * page may call it.
 */
export async function getImportRulesForAdmin(): Promise<ImportRulesView | null> {
  const prisma = getPrisma();
  const page = await prisma.guidePage.findUnique({
    where: { slug: IMPORT_RULES_SLUG },
    select: { id: true, title: true, body: true, rev: true, updatedAt: true },
  });
  if (!page) return null;
  const item = await prisma.changesetItem.findFirst({
    where: { tableName: "guide_pages", recordId: page.id, changeset: { status: "APPLIED", appliedAt: { not: null } } },
    orderBy: [{ changeset: { appliedAt: "desc" } }, { changesetId: "desc" }],
    select: { changeset: { select: { id: true, appliedAt: true } } },
  });
  let lastChange: ImportRulesView["lastChange"] = null;
  if (item?.changeset.appliedAt) {
    const { id, appliedAt } = item.changeset;
    // The Changes log is newest first, so the page counts the changes that sit above this one.
    const newer = await prisma.changeset.count({
      where: { status: "APPLIED", OR: [{ appliedAt: { gt: appliedAt } }, { appliedAt, id: { gt: id } }] },
    });
    lastChange = { id, page: Math.floor(newer / CHANGES_PAGE_SIZE) + 1 };
  }
  return { id: page.id, title: page.title, body: page.body, rev: page.rev, updatedAt: page.updatedAt, lastChange };
}
