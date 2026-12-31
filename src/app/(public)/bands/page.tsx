import type { Metadata } from "next";
import { Suspense } from "react";
import { BANDS_ARTICLE_CLASS, BandFacts, BandList, BandsHeader, bandsPageMetadata } from "@/components/ui/band/bands-page";

/** The band list's metadata (`bandsPageMetadata`): one address, indexed. */
export async function generateMetadata(): Promise<Metadata> {
  return bandsPageMetadata();
}

/** The band list (A5.1, HSA-254). The page itself is in `bands-page`, which the plain public server draws too (HSA-611). */
export default function BandsRoute() {
  return (
    <article className={BANDS_ARTICLE_CLASS}>
      <BandsHeader
        facts={
          <Suspense fallback={null}>
            <BandFacts />
          </Suspense>
        }
      />
      <Suspense fallback={<p className="px-4 py-6">Loading…</p>}>
        <BandList />
      </Suspense>
    </article>
  );
}
