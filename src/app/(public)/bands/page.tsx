import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { BandListView } from "@/components/ui/band/band-list-view";
import { listPublicBands } from "@/lib/data/public/band";
import { bandThemeClass } from "@/lib/band-theme";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

/** The band list (A5.1, HSA-254). It has no search, so it has one address, and that address is indexed. */
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: `Bands – ${SITE_NAME}`,
    description: "Robert Hunter's own bands and the bands he sat in with, with their members and the number of shows.",
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}/bands` },
  };
}

/** The list reads at request time: the build has no database. */
async function BandList() {
  return <BandListView list={await listPublicBands()} />;
}

export default function BandsRoute() {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Bands</h1>
      <p className="text-body">
        The bands Robert Hunter led or played in, and the bands he sat in with. Open a band to see its members, its shows and the songs
        written for it.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <BandList />
      </Suspense>
    </article>
  );
}
