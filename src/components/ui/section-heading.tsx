import type { ReactNode } from "react";

/**
 * The heading of a section on a public page (round 3): the heading serif (`font-display`), with a
 * thin line that runs to the end of the row. `id` lets the section name itself with
 * `aria-labelledby`. Headings only: the section's content stays in the sans.
 */
export function SectionHeading({ id, level = 2, children }: { id?: string; level?: 2 | 3; children: ReactNode }) {
  const Tag = level === 2 ? "h2" : "h3";
  return (
    <Tag
      id={id}
      className={`mb-3.5 flex items-baseline gap-3 font-display font-semibold text-ink after:h-px after:flex-1 after:translate-y-[-0.375rem] after:bg-line ${level === 2 ? "text-section" : "text-lead"}`}
    >
      {children}
    </Tag>
  );
}
