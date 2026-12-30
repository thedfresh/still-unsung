import type { ReactNode } from "react";

/** The rule after the words of each look: a thin grey line, or the band's bar colour on a show page (3:1). */
const LOOKS = {
  page: "after:h-px after:translate-y-[-0.375rem] after:bg-line",
  band: "after:h-0.5 after:translate-y-[-0.3rem] after:bg-band-bar",
} as const;

/**
 * For a page whose `band` headings stand beside the headings of a list (22 px, `text-group`): put it
 * on the page, and every section heading in it takes that size. The band page has it (HSA-675).
 */
export const LIST_SIZE_HEADINGS = "[--text-show-heading:var(--text-group)] [--text-show-heading--line-height:var(--text-group--line-height)]";

/**
 * The heading of a section on a public page (round 3): the heading serif (`font-display`), with a
 * line that runs to the end of the row, the edge of its column. `id` lets the section name itself
 * with `aria-labelledby`. Headings only: the section's content stays in the sans. The `band` look
 * (the show page, HSA-567) is one size for every section (19 px, HSA-570), with a rule in the band's bar colour,
 * so each section reads as distinct; it needs a band theme class above it.
 */
export function SectionHeading({ id, level = 2, look = "page", children }: { id?: string; level?: 2 | 3; look?: keyof typeof LOOKS; children: ReactNode }) {
  const Tag = level === 2 ? "h2" : "h3";
  const size = look === "band" ? "text-show-heading" : level === 3 ? "text-lead" : "text-section";
  return (
    <Tag id={id} className={`mb-3.5 flex items-baseline gap-3 font-display font-semibold text-ink after:min-w-8 after:flex-1 ${LOOKS[look]} ${size}`}>
      {children}
    </Tag>
  );
}
