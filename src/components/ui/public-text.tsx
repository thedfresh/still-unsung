import type { ReactNode } from "react";
import { MarkdownBody } from "@/components/ui/markdown-body";
import { renderText } from "@/lib/data/text";

/**
 * The text of a public note or page: Markdown, with each wikilink resolved to the record's
 * address today, or to plain words when the record is private or missing (architecture 2.15).
 * Every public page shows prose through this component. `trailing` sits inline at the end of the
 * last paragraph.
 */
export async function PublicText({ source, trailing }: { source: string; trailing?: ReactNode }) {
  return <MarkdownBody source={await renderText(source)} links trailing={trailing} />;
}
