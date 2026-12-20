import { jsonLdText } from "@/lib/json-ld";

/** One `<script type="application/ld+json">` tag for each block. A page with several blocks uses it. */
export function JsonLdBlocks({ blocks }: { blocks: readonly unknown[] }) {
  return blocks.map((block, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(block) }} />);
}
