import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";

/** A record's facts as labelled lines under a heading: "Kind", "Shows from". */
export function Facts({ id, title, facts }: { id: string; title: string; facts: [string, ReactNode][] }) {
  return (
    <section aria-labelledby={id}>
      <SectionHeading id={id} look="band">
        {title}
      </SectionHeading>
      <FactLines facts={facts} />
    </section>
  );
}

/** The labelled lines alone, for a section that adds more around them. */
export function FactLines({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
      {facts.map(([label, value], i) => (
        <div key={`${label}-${i}`} className="contents">
          <dt className="font-semibold text-ink">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
