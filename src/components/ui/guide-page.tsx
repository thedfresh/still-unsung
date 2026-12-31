import { PAGE_COLUMN, PAGE_TITLE } from "@/components/ui/styles";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { TextbookGuide } from "@/components/ui/guide/textbook-guide";
import { PublicText } from "@/components/ui/public-text";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicGuidePage } from "@/lib/data/guide-pages";
import { hasGuideBlocks } from "@/lib/guide-pages/blocks";

async function GuideText({ slug, fallback, section }: { slug: string | Promise<string>; fallback: ReactNode; section?: string }) {
  await connection(); // The page reads at request time: the build has no database.
  const page = await getPublicGuidePage(await slug);
  if (section !== undefined) {
    // The fixed text always shows; the page's text is one more section after it.
    return (
      <>
        {fallback}
        {page && page.body.trim() !== "" ? (
          <>
            <h2 className="text-lead font-semibold text-ink">{section}</h2>
            <PublicText source={page.body} />
          </>
        ) : null}
      </>
    );
  }
  if (!page) return fallback;
  return (
    <>
      <h1 className={PAGE_TITLE}>{page.title}</h1>
      <PublicText source={page.body} />
    </>
  );
}

/**
 * The article of the guide at `/guides/<slug>`. A guide with a Listen or a Go deeper block takes
 * the textbook layout (`TextbookGuide`); any other is one column of text, as `GuidePage` draws it.
 */
export function GuideArticlePage({ slug }: { slug: string | Promise<string> }) {
  return (
    <Suspense fallback={null}>
      <GuideByLayout slug={slug} />
    </Suspense>
  );
}

async function GuideByLayout({ slug }: { slug: string | Promise<string> }) {
  await connection(); // The page reads at request time: the build has no database.
  const page = await getPublicGuidePage(await slug);
  return page ? <GuideBody title={page.title} body={page.body} /> : null;
}

/** One column of text, for a guide with no blocks and for the fixed pages. */
const COLUMN = `${bandThemeClass({ slug: "robert-hunter" })} ${PAGE_COLUMN} flex flex-col gap-4 py-6 *:max-w-3xl`;

/** A guide's title and text in the layout its text asks for. The admin's preview draws it too. */
export function GuideBody({ title, body, preview }: { title: string; body: string; preview?: boolean }) {
  if (hasGuideBlocks(body)) return <TextbookGuide title={title} body={body} preview={preview} />;
  return (
    <article className={COLUMN}>
      <h1 className={PAGE_TITLE}>{title}</h1>
      <PublicText source={body} />
    </article>
  );
}

/**
 * A guide page: the public guide page record with this slug, its title and its
 * text through the text module. With no public record, `fallback` shows instead (the plain first
 * text of the about and credits pages). With `section`, the fixed `fallback` always shows and the
 * record's text follows it under that heading (the contributors on the credits page).
 */
export function GuidePage({ slug, fallback, section }: { slug: string | Promise<string>; fallback?: ReactNode; section?: string }) {
  return (
    <article className={COLUMN}>
      <Suspense fallback={null}>
        <GuideText slug={slug} fallback={fallback ?? null} section={section} />
      </Suspense>
    </article>
  );
}
