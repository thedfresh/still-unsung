"use client";

import Link from "next/link";
import { INDEX_LINK_CLASS, IndexRow } from "@/components/admin/index/index-parts";
import { Section } from "@/components/admin/record-editor/controls";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { countNote } from "@/lib/data/wording/record-groups";
import type { WorkEditData } from "@/lib/works/edit-types";

/**
 * "Every performance" (HSA-503): one line per show with a segment of the work, oldest first, with
 * the band's stripe and name. A line opens the show with its segment panel on the work's row;
 * there ‹ › steps through the work's rows and on to the next show of this list.
 */
export function PerformancesSection({ data }: { data: Pick<WorkEditData, "title" | "performances"> }) {
  const { performances } = data;
  return (
    <Section id="performances" title="Every performance" kind="played" note={countNote(performances.length, "show")}>
      {performances.length === 0 ? (
        <p className={HINT_CLASS}>No show has a segment of this work yet.</p>
      ) : (
        <ol aria-label={`Every performance of ${data.title}`} className="flex flex-col">
          {performances.map((performance) => (
            <IndexRow key={performance.segmentId} id={performance.segmentId} current={false} stripe={performance.stripe}>
              <Link href={performance.showHref} className={INDEX_LINK_CLASS}>
                {[performance.date, performance.place].filter(Boolean).join(" · ")}
              </Link>
              {performance.band ? <span className="text-small text-muted">{performance.band}</span> : null}
            </IndexRow>
          ))}
        </ol>
      )}
    </Section>
  );
}
