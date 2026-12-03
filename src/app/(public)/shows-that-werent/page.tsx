import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicText } from "@/components/ui/public-text";
import { ShowCard } from "@/components/ui/show/show-card";
import { LINK } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { listShowsThatWereNot } from "@/lib/data/public/show-werent";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: `Shows that weren't – ${SITE_NAME}`,
    description: "Shows that were listed somewhere but did not happen as Robert Hunter shows: canceled, spurious, or Hunter did not perform.",
    alternates: { canonical: `${siteOriginFromHeaders(await headers())}/shows-that-werent` },
  };
}

/** The list reads at request time: the build has no database. */
async function ShowsThatWerent() {
  await connection();
  const rows = await listShowsThatWereNot();
  if (rows.length === 0) return <p className="text-body">The archive lists no such show yet.</p>;
  return (
    <ol role="list">
      {rows.map((row) => (
        <ShowCard key={row.card.id} card={row.card} headingLevel={2}>
          <p className="text-small font-semibold text-ink">{row.notice}</p>
          {row.notes.map((note) => (
            <div key={note.id} className="text-small text-body">
              <PublicText source={note.body} />
            </div>
          ))}
        </ShowCard>
      ))}
    </ol>
  );
}

/**
 * Shows that weren't (item 149): every public show that was canceled, spurious, or that Hunter did
 * not perform at, with its public notes. These shows count nowhere and are left out of browsing.
 */
export default function ShowsThatWerentPage() {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6`}>
      <h1 className="text-section font-semibold text-ink">Shows that weren&apos;t</h1>
      <p className="text-body">
        People often send in shows that were not Robert Hunter shows. These are the shows the archive knows of that were canceled, that never
        took place as listed, or where Hunter did not perform. They count in no number on this site. The{" "}
        <Link href="/shows?all=1" className={LINK}>
          show list with every show
        </Link>{" "}
        has them too.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <ShowsThatWerent />
      </Suspense>
    </article>
  );
}
