import { PAGE_TITLE } from "@/components/ui/styles";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { PublicText } from "@/components/ui/public-text";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicGuidePage } from "@/lib/data/guide-pages";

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
 * A guide page: the public guide page record with this slug, its title and its
 * text through the text module. With no public record, `fallback` shows instead (the plain first
 * text of the about and credits pages). With `section`, the fixed `fallback` always shows and the
 * record's text follows it under that heading (the contributors on the credits page).
 */
export function GuidePage({ slug, fallback, section }: { slug: string | Promise<string>; fallback?: ReactNode; section?: string }) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6`}>
      <Suspense fallback={null}>
        <GuideText slug={slug} fallback={fallback ?? null} section={section} />
      </Suspense>
    </article>
  );
}
