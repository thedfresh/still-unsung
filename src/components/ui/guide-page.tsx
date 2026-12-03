import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { PublicText } from "@/components/ui/public-text";
import { bandThemeClass } from "@/lib/band-theme";
import { getPublicGuidePage } from "@/lib/data/guide-pages";

async function GuideText({ slug, fallback }: { slug: string | Promise<string>; fallback: ReactNode }) {
  await connection(); // The page reads at request time: the build has no database.
  const page = await getPublicGuidePage(await slug);
  if (!page) return fallback;
  return (
    <>
      <h1 className="text-section font-semibold text-ink">{page.title}</h1>
      <PublicText source={page.body} />
    </>
  );
}

/**
 * A guide page (architecture P17): the public guide page record with this slug, its title and its
 * text through the text module. With no public record, `fallback` shows instead (the plain first
 * text of the about and credits pages).
 */
export function GuidePage({ slug, fallback }: { slug: string | Promise<string>; fallback?: ReactNode }) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6`}>
      <Suspense fallback={null}>
        <GuideText slug={slug} fallback={fallback ?? null} />
      </Suspense>
    </article>
  );
}
