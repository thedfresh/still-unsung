import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ui/section-heading";
import { UncertainMark } from "@/components/ui/uncertain-mark";

/** One line of a short list on a record page: a name and its facts. */
export interface NamedLine {
  key: number | string;
  name: ReactNode;
  /** The facts, joined by " · ". An empty or null fact drops out. */
  facts: (string | null)[];
  /** The doubt of the line in words ("possible"): a "?" mark follows the facts. */
  doubt?: string | null;
}

/**
 * A short list on a record page under a heading: the members of a band, the bands of a person.
 * `stacked` puts the facts under the name; `inline` puts them after it.
 */
export function NamedLines({
  id,
  title,
  note,
  lines,
  layout = "stacked",
}: {
  id: string;
  title: string;
  note?: string;
  lines: NamedLine[];
  layout?: "stacked" | "inline";
}) {
  if (lines.length === 0) return null;
  const row = layout === "stacked" ? "flex flex-col border-b border-line py-1.5" : "flex flex-wrap items-baseline gap-x-2 border-b border-line py-1.5";
  return (
    <section aria-labelledby={id}>
      <SectionHeading id={id} look="band">
        {title}
      </SectionHeading>
      {note && <p className="mb-2 text-small text-body">{note}</p>}
      <ul role="list" className="flex flex-col">
        {lines.map((line) => (
          <li key={line.key} className={row}>
            {layout === "stacked" ? <span className="font-medium text-ink">{line.name}</span> : line.name}
            <span className="text-small text-body">
              {line.facts.filter(Boolean).join(" · ")}
              <UncertainMark doubt={line.doubt} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
