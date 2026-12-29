import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { CiteLine } from "@/components/ui/cite-line";
import { EditLink } from "@/components/ui/edit-link";
import { island } from "@/components/ui/island";
import { BandHero } from "@/components/ui/band-hero";
import { PublicText } from "@/components/ui/public-text";
import { WrittenAbout } from "./written-about";
import type { PublicMention, PublicWrittenAbout } from "@/lib/data/public/show-types";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { markdownPath } from "@/lib/markdown/copy-ends";
import { publicHref } from "@/lib/record-links";
import { pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { OutsideLinks, type OutsideLink } from "./outside-links";
import { RECORD_KINDS, type RecordKind } from "./record-kinds";

/** The curator's Edit link: an island on the plain public server (HSA-607), as on the show page. */
const RecordEditLink = island("edit-link", EditLink);

/** What the frame reads from every record: its address and its foot sections. */
export interface FramedRecord {
  id: number;
  slug: string;
  /** The record's page text, shown at the top of the card (item 144). */
  pageText: string | null;
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  links: OutsideLink[];
}

/** A title longer than this many characters gets the smaller size, so it wraps in fewer lines (HSA-663). */
const LONG_TITLE = 30;

/**
 * The record-page frame (HSA-663): the JSON-LD, then the tinted band of the show page
 * (`BandHero`) across the whole width, under the site header. In it, in order: the breadcrumb,
 * the kind's label with the Edit link, the name in the heading serif, the page's own lines and
 * the key facts in one row. The band's colour is the top rule: a band page's own, else Robert
 * Hunter's. Then the body: page text and the page's own sections in `children`, each as wide as
 * its content. Then the foot (written about, elsewhere), unless the page places those itself, and
 * the cite line. No summary sentence: the summary is only in the metadata and the Markdown copy. The page gives only what is its own.
 */
export async function RecordPage({
  kind,
  record,
  name,
  label,
  header,
  jsonLd,
  theme,
  about,
  chain = [],
  chainInHeader = true,
  facts,
  belowFacts,
  titleAside,
  foot,
  children,
}: {
  kind: RecordKind;
  record: FramedRecord;
  /** The record's name: the `<h1>`, the last breadcrumb step and the citation's title. */
  name: string;
  /** The line above the name: "Band", "Venue". A song page has none. */
  label?: ReactNode;
  /** More lines in the header, under the name. */
  header?: ReactNode;
  /** The JSON-LD of the record, from the page's address. */
  jsonLd: (url: string) => Record<string, unknown>;
  /** The band theme class of the page. */
  theme: string;
  /** For a screen reader, what the outside links are about: "the band". */
  about: string;
  /** The steps between the list page and the record: a place's chain. */
  chain?: Crumb[];
  /** False: the visible breadcrumb is only the list, because a line of the header holds the chain (a place's town and region). The JSON-LD keeps the chain. */
  chainInHeader?: boolean;
  /** The key facts at the foot of the header: one row (`FactTiles`). */
  facts?: ReactNode;
  /** What fills the bottom of the header under the key facts, on its bottom edge (the song's year chart). None: a small space. */
  belowFacts?: ReactNode;
  /** Beside the title, at the right on a wide screen and under the header's lines on a phone (the song's lyrics link). */
  titleAside?: ReactNode;
  /** The two columns of the foot. By default, "written about" and the outside links. Null: no foot; the page places those sections itself. */
  foot?: { start: ReactNode; end: ReactNode } | null;
  children: ReactNode;
}) {
  const { list } = RECORD_KINDS[kind];
  const origin = siteOriginFromHeaders(await headers());
  const url = `${origin}${publicHref(kind, record.slug) ?? list.path}`;
  const steps: Crumb[] = [list, ...chain];
  const crumbs = breadcrumbJsonLd([...steps.map((step) => ({ name: step.name, url: `${origin}${step.path ?? list.path}` })), { name, url }]);
  const columns = foot === null ? null : (foot ?? {
    start: <WrittenAbout writtenAbout={record.writtenAbout} mentionedIn={record.mentionedIn} />,
    end: <OutsideLinks links={record.links} about={about} />,
  });

  const titleSize = name.length > LONG_TITLE ? "text-title sm:text-4xl lg:text-5xl" : "text-record-phone sm:text-record";
  const title = (
    // Beside an aside, the title takes the free width and shrinks first, so the aside stays at its right while both fit.
    <div className={`flex min-w-0 flex-col gap-2 ${titleAside ? "flex-[1_1_32rem]" : ""}`}>
      <h1 className={`break-words font-display font-semibold tracking-tight text-ink ${titleSize}`}>{name}</h1>
      {header}
    </div>
  );

  return (
    <>
      <article className={`${theme} w-full`}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(jsonLd(url)) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
        <BandHero
          theme={theme}
          band={label}
          top={<Breadcrumbs steps={chainInHeader ? steps : [list]} current={name} tinted />}
          actions={<RecordEditLink type={kind} id={record.id} />}
          heading={
            titleAside ? (
              <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
                {title}
                {titleAside}
              </div>
            ) : (
              title
            )
          }
          facts={facts ? <div className="mt-4">{facts}</div> : null}
        >
          {belowFacts ?? <div className="pb-5" />}
        </BandHero>
        <div data-record-body className="mx-auto w-full max-w-page px-4 py-6 sm:px-6 lg:px-10">
          {/* Each section is as wide as its content (HSA-663), never wider than the column: a heading's rule ends with its section. A long list takes the whole column (`ListSection`). */}
          <div className="flex flex-col items-start gap-6 *:max-w-full">
            {record.pageText ? <PublicText source={record.pageText} /> : null}
            {children}
          </div>
          {columns && (
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {columns.start}
              {columns.end}
            </div>
          )}
        </div>
      </article>
      <CiteLine url={url} title={name} />
    </>
  );
}

/**
 * The metadata of a record page (`pageMetadata`): the title, the page's summary as the
 * description, the Open Graph card, and a canonical link to the plain address, so every page of
 * its long list points to the first.
 */
export async function recordMetadata(kind: RecordKind, record: { name: string; slug: string; summary: string } | null): Promise<Metadata> {
  const { noun, titleWord } = RECORD_KINDS[kind];
  const path = record && publicHref(kind, record.slug);
  if (!record || !path) return { title: `${noun} not found` };
  return pageMetadata({ title: `${record.name} – ${titleWord} – ${SITE_NAME}`, description: record.summary, path, ...(kind === "Work" ? { markdown: markdownPath(path) } : {}) });
}

/** Two sections side by side on wide screens: the facts and a short list next to them. */
export function SideBySide({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-6 md:grid-cols-2">{children}</div>;
}

/**
 * The route of a record page: the page streams inside a Suspense boundary, with a plain
 * "Loading…" until it is ready. The proxy has already answered a missing record with a real 404.
 */
export function recordRoute<P extends object>(Page: (props: P) => Promise<ReactNode>) {
  return function RecordRoute(props: P) {
    return (
      <Suspense fallback={<p className="mx-auto w-full max-w-page p-8">Loading…</p>}>
        <Page {...props} />
      </Suspense>
    );
  };
}
