import type { PrismaClient } from "@/generated/prisma/client";
import { visibleWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { parseGuide } from "@/lib/guide-pages/blocks";
import { FIELD_GUIDE_PATH, FIELD_GUIDE_SLUG } from "@/lib/guide-pages/field-guide";
import { readTapesCounts, type TapesCounts } from "./tapes-wanted";

/** One era of the Field Guide: a chapter's title and years, and the link to it. */
export interface FieldGuideEra {
  title: string;
  /** "1978–84"; null when the chapter's heading has no years. */
  years: string | null;
  href: string;
}

/** The Field Guide card: the guide's address and its eras, in the guide's order. */
export interface FieldGuideCard {
  href: string;
  eras: FieldGuideEra[];
}

/** What the featured cards of the home page and the Explore page read (HSA-667). */
export interface FeaturedPages {
  /** Null when the Field Guide is not public or has no text: its card is hidden. */
  fieldGuide: FieldGuideCard | null;
  tapes: TapesCounts;
}

/**
 * The Field Guide card: the guide's chapters as the guide page draws them (`parseGuide`), so the
 * links follow a renamed chapter. Null when the page is not public or its text is blank, as the
 * menu judges a guide page (`pagesWithContent`). One query.
 */
export async function readFieldGuideCard(db: PrismaClient = getPrisma()): Promise<FieldGuideCard | null> {
  const page = await db.guidePage.findFirst({ where: { slug: FIELD_GUIDE_SLUG, ...visibleWhere("guidePage") }, select: { body: true } });
  if (!page || page.body.trim() === "") return null;
  const eras = parseGuide(page.body).chapters.map((chapter) => ({ title: chapter.title, years: chapter.years, href: `${FIELD_GUIDE_PATH}#${chapter.id}` }));
  return { href: FIELD_GUIDE_PATH, eras };
}

/** The featured cards' reads: the Field Guide's eras and the counts of the tapes page (`readTapesCounts`). A fixed number of queries. */
export async function readFeatured(db: PrismaClient = getPrisma()): Promise<FeaturedPages> {
  const [fieldGuide, tapes] = await Promise.all([readFieldGuideCard(db), readTapesCounts(db)]);
  return { fieldGuide, tapes };
}
