import type { Metadata } from "next";
import type { ComponentType } from "react";
import type { RecordKind } from "@/components/ui/record/record-kinds";
import { resolve } from "@/lib/data/addresses";
import { FAMILIES } from "@/lib/data/addresses/paths";
import type { PageRoute } from "@/public-server/pages";

/** What a record page gives the plain server: the kind, the read, the metadata and the page itself. */
export interface RecordPageParts<R> {
  kind: RecordKind;
  /** The public record of a slug, or null (the read the Next.js route makes). */
  read: (slug: string) => Promise<R | null>;
  /** The page's metadata, as the Next.js route's `generateMetadata` gives it. */
  metadata: (record: R) => Promise<Metadata>;
  /** The page inside `<main>`: the shared component the Next.js route draws (`SongArticle`). */
  Page: ComponentType<{ record: R; query: URLSearchParams }>;
  /**
   * The query keys the page reads: the sort of its tables (`sort`, `dir`), a band page's tab (`view`). An address with any
   * other key goes to Next.js, which answers it as it always has.
   */
  reads?: readonly string[];
}

/** The keys a record page's sort table reads from the address. */
export const SORT_KEYS: readonly string[] = ["sort", "dir"];

/**
 * A record page on the plain server (HSA-609): `/<family>/<slug>` of one kind (a song, and later a
 * place, a person, a band), drawn by the page's shared component as the Next.js route draws it.
 * The page is drawn only when `resolve` gives the record of this kind, as `src/proxy.ts` asks it:
 * an old slug's 301, a merged record's 301, a 410 for a deleted or private record and a 404 go to
 * Next.js, which answers them through `src/proxy.ts`.
 */
export function recordPageRoute<R>({ kind, read, metadata, Page, reads = SORT_KEYS }: RecordPageParts<R>): PageRoute {
  return {
    pattern: new RegExp(`^${FAMILIES[kind]}/([^/]+)$`),
    async load(match, url) {
      if ([...url.searchParams.keys()].some((key) => !reads.includes(key))) return null;
      const answer = await resolve(match[0]);
      if (answer.type !== "record" || answer.kind !== kind) return null;
      const record = await read(match[1]);
      if (!record) return null;
      return { metadata: await metadata(record), body: <Page record={record} query={url.searchParams} /> };
    },
  };
}
