import type { ReactNode } from "react";
import { MarkdownBody } from "@/components/ui/markdown-body";
import { renderText } from "@/lib/data/text";

/**
 * The text of a public note or page: Markdown, with each wikilink resolved to the record's
 * address today, or to plain words when the record is private or missing.
 * Every public page shows prose through this component. `leading` sits inline at the start of
 * the first paragraph, `trailing` at the end of the last one.
 */
export async function PublicText({ source, leading, trailing }: { source: string; leading?: ReactNode; trailing?: ReactNode }) {
  return <MarkdownBody source={await renderText(source)} links leading={leading} trailing={trailing} />;
}
