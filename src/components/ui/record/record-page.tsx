import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { CiteLine } from "@/components/ui/cite-line";
import { EditLink } from "@/components/ui/edit-link";
import { island } from "@/components/ui/island";
import { PublicText } from "@/components/ui/public-text";
import { SMALL_LABEL } from "@/components/ui/styles";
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

/**
 * The record-page frame: the JSON-LD, the breadcrumb, the header
 * (the kind's label, the name in the heading serif, the page's own lines) over a neutral rule (a
 * band page: the band's colour), the
 * facts row, then the body: page text, summary and the page's own sections in `children`. Then the
 * foot (written about, elsewhere) and the cite line. The band theme colours only the label and the
 * section headings. The page gives only what is its own.
 */
export async function RecordPage({
  kind,
  record,
  name,
  label,
  header,
  summary,
  jsonLd,
  theme,
  about,
  chain = [],
  facts,
  foot,
  bandRule = false,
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
  /** A line under the header. A page whose header and tiles say it all has none: its description is in its metadata. */
  summary?: string;
  /** The JSON-LD of the record, from the page's address. */
  jsonLd: (url: string) => Record<string, unknown>;
  /** The band theme class of the page. */
  theme: string;
  /** For a screen reader, what the outside links are about: "the band". */
  about: string;
  /** The steps between the list page and the record: a place's chain. */
  chain?: Crumb[];
  /** The facts row under the header: a page's key facts (`FactTiles`). */
  facts?: ReactNode;
  /** The two columns of the foot. By default, "written about" and the outside links. */
  foot?: { start: ReactNode; end: ReactNode };
  /** The rule under the header in the theme's band colour (a band page), not the neutral line. */
  bandRule?: boolean;
  children: ReactNode;
}) {
  const { list } = RECORD_KINDS[kind];
  const origin = siteOriginFromHeaders(await headers());
  const url = `${origin}${publicHref(kind, record.slug) ?? list.path}`;
  const steps: Crumb[] = [list, ...chain];
  const crumbs = breadcrumbJsonLd([...steps.map((step) => ({ name: step.name, url: `${origin}${step.path ?? list.path}` })), { name, url }]);
  const columns = foot ?? {
    start: <WrittenAbout writtenAbout={record.writtenAbout} mentionedIn={record.mentionedIn} />,
    end: <OutsideLinks links={record.links} about={about} />,
  };

  return (
    <>
      <article className={`${theme} mx-auto w-full max-w-site px-4 py-4 sm:px-6 sm:py-6`}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(jsonLd(url)) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
        <Breadcrumbs steps={steps} current={name} className="mb-3" />
        <header className={`flex flex-col gap-2 pb-5 ${bandRule ? "border-b-4 border-band-bar" : "border-b border-line"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {label ? <p className={`${SMALL_LABEL} text-band-ink`}>{label}</p> : <span />}
            <RecordEditLink type={kind} id={record.id} />
          </div>
          <h1 className="break-words font-display text-title font-semibold text-ink sm:text-5xl">{name}</h1>
          {header}
        </header>
        {facts ? <div className="mt-5">{facts}</div> : null}
        <div className="mt-6 flex flex-col gap-6">
          {record.pageText ? <PublicText source={record.pageText} /> : null}
          {summary ? <p className="text-body">{summary}</p> : null}
          {children}
        </div>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {columns.start}
          {columns.end}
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
      <Suspense fallback={<p className="mx-auto w-full max-w-site p-8">Loading…</p>}>
        <Page {...props} />
      </Suspense>
    );
  };
}
