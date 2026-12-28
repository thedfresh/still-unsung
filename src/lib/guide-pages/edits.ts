import type { Edit } from "@/lib/changes/draft-change";
import { slugProblem } from "@/lib/data/addresses/slugs";
import { publicMarkField } from "@/lib/data/visibility/filters";
import { IMPORT_RULES_SLUG } from "@/lib/import-rules";
import type { BuiltEdits } from "@/lib/records/edit-values";

/**
 * The guide page editor's draft and its edits (HSA-629). A guide page is a title and a body
 * (Markdown with wikilinks) with a public mark. Its slug (the address name) is set when the page
 * is made. Pure: no database, no React.
 */

/** What the editor's form holds. */
export interface GuidePageDraft {
  title: string;
  body: string;
  /** Who sees the page: true for readers too. The save names the flag (`publicMarkField`). */
  publicMark: boolean;
}

/** One guide page as the editor reads it: its ID, its `rev`, its address name and its draft. */
export interface GuidePageEditData {
  id: number;
  rev: number;
  slug: string;
  /** True for the import rules page: it stays private, so the editor has no public switch. */
  rulesPage: boolean;
  /** The page's public address, or null when it has none. */
  publicHref: string | null;
  draft: GuidePageDraft;
}

/** The longest title the form takes. */
export const GUIDE_TITLE_MAX = 300;

/**
 * The one update edit of a guide page: only the fields that changed. The import rules page never
 * sends its public mark (the save refuses it). An empty title is a problem, not an edit.
 */
export function buildGuidePageEdits(page: Pick<GuidePageEditData, "id" | "rulesPage">, rev: number, base: GuidePageDraft, work: GuidePageDraft): BuiltEdits {
  const problems: string[] = [];
  const fields: Record<string, unknown> = {};
  const title = work.title.trim();
  if (title === "") problems.push("Give the page a title.");
  else if (title.length > GUIDE_TITLE_MAX) problems.push(`A title has at most ${GUIDE_TITLE_MAX} characters.`);
  if (title !== base.title.trim()) fields.title = title;
  if (work.body !== base.body) fields.body = work.body;
  if (!page.rulesPage && work.publicMark !== base.publicMark) Object.assign(fields, publicMarkField(work.publicMark));
  const edits: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "GuidePage", id: page.id, rev, fields }];
  return { edits, problems };
}

/** What the "New guide page" form sends. */
export interface NewGuidePageInput {
  title: string;
  slug: string;
  evidence: unknown;
}

/**
 * The typed title and address name of a new guide page, or what is wrong with them, in words for
 * the form. The address name follows the slug rule of every record (`slugProblem`); the import
 * rules page's name is taken. Whether another page has it is the server's check.
 */
export function readNewGuidePage(title: string, slug: string): { ok: true; title: string; slug: string } | { ok: false; error: string } {
  const cleanTitle = title.trim();
  const cleanSlug = slug.trim();
  if (cleanTitle === "") return { ok: false, error: "Give the page a title." };
  if (cleanTitle.length > GUIDE_TITLE_MAX) return { ok: false, error: `A title has at most ${GUIDE_TITLE_MAX} characters.` };
  if (cleanSlug === "") return { ok: false, error: "Give the page an address name." };
  const problem = slugProblem(cleanSlug);
  if (problem) return { ok: false, error: problem.replace(/^A slug/, "An address name") };
  if (cleanSlug === IMPORT_RULES_SLUG) return { ok: false, error: `The address name ${IMPORT_RULES_SLUG} belongs to the import rules page.` };
  return { ok: true, title: cleanTitle, slug: cleanSlug };
}

/** The ref of the new page in its save. */
export const NEW_GUIDE_PAGE_REF = "new-guide-page";

/** The one create edit of a new guide page: the title, the address name and an empty body. It starts not public. */
export function newGuidePageEdits(title: string, slug: string): Edit[] {
  return [{ op: "create", type: "GuidePage", ref: NEW_GUIDE_PAGE_REF, fields: { title, slug, body: "", ...publicMarkField(false) } }];
}

/** The title and text of a kept draft of the guide editor (`useRecordDraft`), or null when there is none that reads. */
export function keptGuideText(kept: unknown): Pick<GuidePageDraft, "title" | "body"> | null {
  const work = (kept as { work?: Partial<GuidePageDraft> } | null)?.work;
  return typeof work?.title === "string" && typeof work.body === "string" ? { title: work.title, body: work.body } : null;
}
