"use client";

import Link from "next/link";
import { useViewerRole } from "@/components/ui/use-viewer-role";
import { FULL_SOURCES_LINK, SOURCES_VIEW_LINK } from "@/lib/data/wording";
import { showViewHref } from "@/lib/shows/show-views";
import { LINK } from "@/components/ui/styles";

/**
 * A link to a show's Sources view, for a signed-in curator only (HSA-419). The page passes only
 * the slug: the link's text and its address are built here, after `/api/viewer` says the viewer is
 * an admin, so neither is in the page's data. `card` is the Sources and credits card's link;
 * `inline` is the end of the Sources line.
 */
export function SourcesViewLink({ slug, kind }: { slug: string; kind: "card" | "inline" }) {
  if (useViewerRole() !== "ADMIN") return null;
  const href = showViewHref(slug, "sources");
  if (kind === "card") {
    return (
      <p className="mt-2.5">
        <Link href={href} className={`${LINK} text-small font-semibold`}>
          {SOURCES_VIEW_LINK}
        </Link>
      </p>
    );
  }
  return (
    <>
      {" · "}
      <Link href={href} className={LINK}>
        {FULL_SOURCES_LINK}
      </Link>
    </>
  );
}
