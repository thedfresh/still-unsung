import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { EditLink } from "@/components/ui/edit-link";
import { PublicText } from "@/components/ui/public-text";
import { CiteBlock, WrittenAbout } from "@/components/ui/show/show-foot";
import { LINK } from "@/components/ui/styles";
import type { PublicMention, PublicWrittenAbout } from "@/lib/data/public/show-types";
import { breadcrumbJsonLd, jsonLdText } from "@/lib/json-ld";
import { publicHref } from "@/lib/record-links";
import { SITE_NAME } from "@/lib/site-config";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { OutsideLinks, type OutsideLink } from "./outside-links";
import { RECORD_KINDS, type RecordKind } from "./record-kinds";

/** What the frame reads from every record: its address, its last change and its foot sections. */
export interface FramedRecord {
  id: number;
  slug: string;
  updatedAt: Date;
  /** The record's page text, shown at the top of the card (item 144). */
  pageText: string | null;
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  links: OutsideLink[];
}

/** A step of the breadcrumb between the list page and the record. A step with no page is plain text. */
export interface Crumb {
  name: string;
  path: string | null;
}

/**
 * The record-page frame (architecture 4.0): the JSON-LD, the breadcrumb, the card with its header
 * and summary, the page's own sections in `children`, the foot (written about, elsewhere) and the
 * cite block. The page gives only what is its own.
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
  foot,
  children,
}: {
  kind: RecordKind;
  record: FramedRecord;
  /** The record's name: the `<h1>`, the last breadcrumb step and the citation's title. */
  name: string;
  /** The line above the name: "Band", "Venue". */
  label: ReactNode;
  /** More lines in the header, under the name. */
  header?: ReactNode;
  summary: string;
  /** The JSON-LD of the record, from the page's address. */
  jsonLd: (url: string) => Record<string, unknown>;
  /** The band theme class of the page. */
  theme: string;
  /** For a screen reader, what the outside links are about: "the band". */
  about: string;
  /** The steps between the list page and the record: a place's chain. */
  chain?: Crumb[];
  /** The two columns of the foot. By default, "written about" and the outside links. */
  foot?: { start: ReactNode; end: ReactNode };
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
    <article className={`${theme} mx-auto w-full max-w-site px-0 py-4 sm:px-6 sm:py-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(jsonLd(url)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <nav aria-label="Breadcrumb" className="mb-3 px-4 text-small sm:px-0">
        <ol className="flex flex-wrap gap-1">
          {steps.map((step, i) => (
            <li key={`${step.name}-${i}`}>
              {step.path ? (
                <Link href={step.path} className={LINK}>
                  {step.name}
                </Link>
              ) : (
                step.name
              )}
              <span aria-hidden="true"> ›</span>
            </li>
          ))}
          <li aria-current="page">{name}</li>
        </ol>
      </nav>
      <div className="overflow-hidden border-y border-l-8 border-band-border bg-paper shadow-card sm:rounded-card sm:border-r">
        <header className="flex flex-col gap-1 border-b border-band-border bg-band-bg px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-band-ink">{label}</p>
            <EditLink type={kind} id={record.id} />
          </div>
          <h1 className="break-words text-section font-semibold text-ink">{name}</h1>
          {header}
        </header>
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
          {record.pageText ? <PublicText source={record.pageText} /> : null}
          <p className="text-body">{summary}</p>
          {children}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 px-4 sm:px-0 md:grid-cols-2">
        {columns.start}
        {columns.end}
      </div>
      <div className="mt-6 flex flex-col gap-4 px-4 sm:px-0">
        <CiteBlock facts={{ url, title: name, updatedAt: record.updatedAt, accessed: new Date() }} />
      </div>
    </article>
  );
}

/**
 * The metadata of a record page: the title, and a canonical link to the plain address, so every
 * page of its long list points to the first.
 */
export async function recordMetadata(kind: RecordKind, record: { name: string; slug: string } | null): Promise<Metadata> {
  const { list, noun } = RECORD_KINDS[kind];
  if (!record) return { title: `${noun} not found` };
  const canonical = `${siteOriginFromHeaders(await headers())}${publicHref(kind, record.slug)}`;
  return { title: `${record.name} – ${list.name.toLowerCase()} – ${SITE_NAME}`, alternates: { canonical } };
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
