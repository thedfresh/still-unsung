import { headers } from "next/headers";
import type { AddressKind } from "@/lib/data/addresses/paths";
import { jsonLdText, recordListJsonLd } from "@/lib/json-ld";
import { siteOriginFromHeaders } from "@/lib/site-url";

/** One `<script type="application/ld+json">` tag for each block. A page with several blocks uses it. */
export function JsonLdBlocks({ blocks }: { blocks: readonly unknown[] }) {
  return blocks.map((block, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(block) }} />);
}

/** The `ItemList` of a list page's records (Places, Bands), with the site's address read from the request. */
export async function RecordListJsonLd({ kind, rows }: { kind: AddressKind; rows: readonly { title: string; slug: string | null }[] }) {
  return <JsonLdBlocks blocks={[recordListJsonLd(kind, rows, siteOriginFromHeaders(await headers()))]} />;
}
