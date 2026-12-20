// Proof B: a plain Node server for two public pages, rendered once to complete HTML with the same
// components and the same public read layer. No React in the browser, no client router.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import { requestStore } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { NotFound } from "./stubs/next-navigation";
// Show page
import { CiteLine } from "@/components/ui/cite-line";
import { ShowHeader } from "@/components/ui/show/show-header";
import { sameEvent } from "@/lib/data/shows/same-event";
import { CompleteView } from "@/components/ui/show/complete-view";
import { getAdjacentPublicShows, getMorePublicShows, getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentQuotes, getPublicShowGaps, getPublicTalkWords } from "@/lib/data/public/show-details";
import { breadcrumbJsonLd, jsonLdText, setlistJsonLd, showJsonLd } from "@/lib/json-ld";
import { bandThemeClass } from "@/lib/band-theme";
import { headingDate, publicDate, showSummary } from "@/lib/data/wording";
import { showTitle } from "@/lib/data/labels";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { buildShowStats } from "@/lib/shows/show-stats";
import { DEFAULT_SHOW_VIEW, showCrumbs, showViewHref } from "@/lib/shows/show-views";
import { sourceTitles } from "@/lib/shows/sources-line";
// Year page
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { FilteredPeriod } from "@/components/ui/show/filtered-period";
import { ShowTimeline, timelineGroups } from "@/components/ui/show/show-timeline";
import { listPeriodShows } from "@/lib/data/public/show-list";
import { parsePeriod, periodPath, periodSteps, periodWords, type Period } from "@/lib/shows/period";
import { packFlags } from "@/lib/shows/show-filters";
import { SHOWS_LEFT_OUT } from "@/components/ui/list/list-view";
// Frame
import { SiteFooter } from "@/components/ui/site-footer";
import { linkedItems, pagesWithContent } from "@/lib/data/menu";
import { MAIN_NAV, SITE_NAME } from "@/lib/site-config";

const CSS = process.env.PROOF_CSS ?? "";

type Head = { title: string; description: string; canonical: string; index: boolean };

function Doc({ head, nav, children }: { head: Head; nav: { href: string; label: string }[]; children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{head.title}</title>
        <meta name="description" content={head.description} />
        <link rel="canonical" href={head.canonical} />
        {!head.index && <meta name="robots" content="noindex, follow" />}
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body className="min-h-full flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only">Skip to main content</a>
        <header className="relative z-20 border-b border-tan bg-cream">
          <div className="mx-auto flex w-full max-w-site flex-wrap items-center gap-x-8 gap-y-2 px-4 py-2.5 sm:px-6 lg:h-18 lg:flex-nowrap lg:py-0">
            <a href="/" className="shrink-0 rounded-control"><img src="/images/still-unsung-logo.png" alt={`${SITE_NAME} home`} width={385} height={276} className="h-10.5 w-auto lg:h-13.5" /></a>
            <nav aria-label="Main"><ul className="flex flex-wrap gap-3">{nav.map((i) => <li key={i.href}><a href={i.href}>{i.label}</a></li>)}</ul></nav>
            <form action="/search" role="search" className="lg:ml-auto"><input name="q" type="search" aria-label="Search" className="border px-2" /></form>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex flex-1 flex-col">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}

async function showPage(slug: string, origin: string) {
  const show = await getPublicShow(slug);
  if (!show) return null;
  const [{ prev, next }, more, gaps, talkWords, quotes] = await Promise.all([getAdjacentPublicShows(show.id), getMorePublicShows(show.id), getPublicShowGaps(show.id), getPublicTalkWords(show.sets), getPublicSegmentQuotes(show.sets)]);
  const setlist = buildShowSetlist(show.sets, talkWords, quotes);
  const url = `${origin}${showViewHref(show.slug, DEFAULT_SHOW_VIEW)}`;
  const steps = showCrumbs(show.date.dateYear).map((s) => ({ name: s.name, url: `${origin}${s.path}` }));
  const blocks = [showJsonLd(show, url, sourceTitles(show.citations)), ...setlistJsonLd(show.sets, origin), breadcrumbJsonLd([...steps, { name: headingDate(show.date), url }])];
  const head = { title: `${showTitle(show)}, ${publicDate(show.date).text} – shows – ${SITE_NAME}`, description: showSummary(show), canonical: url, index: true };
  const body = (
    <article data-show-view="complete" className={`${bandThemeClass(show.band)} w-full bg-paper text-show`}>
      {blocks.map((b, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(b) }} />)}
      <ShowHeader show={show} prev={prev} next={next} view="complete" />
      <div data-show-body className="mx-auto flex w-full max-w-page flex-col gap-4 px-4 pt-8 sm:px-6 lg:px-10">
        <CompleteView show={show} setlist={setlist} stats={buildShowStats(setlist.sets, gaps)} more={more} />
      </div>
      <CiteLine url={url} title={`${showTitle(show)}, ${publicDate(show.date).text}`} />
    </article>
  );
  return { head, body };
}

const linkOf = (period: Period | null) => (period ? { path: periodPath(period), words: periodWords(period) } : null);

async function yearPage(year: string, origin: string) {
  const period = parsePeriod(year);
  if (!period) return null;
  const list = await listPeriodShows(period);
  const words = periodWords(period);
  const path = periodPath(period);
  const crumbs = breadcrumbJsonLd([{ name: "Shows", url: `${origin}/shows` }, { name: words, url: `${origin}${path}` }]);
  const total = list.cards.length;
  const count = total === 1 ? "one show" : `${total} shows`;
  const steps = periodSteps(period, list.years);
  const groups = timelineGroups(list.cards).map((g) => ({ key: g.key, ids: g.cards.map((c) => c.id) }));
  const head = { title: `Shows in ${words} – ${SITE_NAME}`, description: `Every show the archive records in ${words}, in date order, with its setlist.`, canonical: `${origin}${path}`, index: true };
  const body = (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <Breadcrumbs steps={[{ name: "Shows", path: "/shows" }]} current={words} />
      <h1 className="font-display text-title font-semibold text-ink">Shows in {words}</h1>
      <p className="text-body">{total === 0 ? `The archive records no show in ${words}.` : `The archive records ${count} in ${words}.`} {SHOWS_LEFT_OUT}</p>
      <FilteredPeriod base={{ path, words, year: period.from.year, before: linkOf(steps.before), after: linkOf(steps.after), flags: packFlags(list.flags), every: packFlags(list.every), span: list.span, groups }}>
        <ShowTimeline cards={list.cards} />
      </FilteredPeriod>
    </article>
  );
  return { head, body };
}

const publicDir = path.resolve(import.meta.dirname, "../../../public");

http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (url.pathname === "/styles.css" && CSS) { res.writeHead(200, { "content-type": "text/css" }); fs.createReadStream(CSS).pipe(res); return; }
  if (url.pathname.startsWith("/images/")) { const f = path.join(publicDir, url.pathname); if (fs.existsSync(f)) { fs.createReadStream(f).pipe(res); return; } }
  const origin = `http://${req.headers.host}`;
  requestStore.run(new Map(), async () => {
    try {
      const m = /^\/shows\/(.+)$/.exec(url.pathname);
      const page = m ? (/^\d{4}$/.test(m[1]) ? await yearPage(m[1], origin) : await showPage(m[1], origin)) : null;
      if (!page) { res.writeHead(404, { "content-type": "text/plain" }); res.end("Not found"); return; }
      const nav = linkedItems(MAIN_NAV, await pagesWithContent());
      const stream = renderToPipeableStream(<Doc head={page.head} nav={nav}>{page.body}</Doc>, {
        onAllReady() { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); stream.pipe(res); },
        onShellError(err) { console.error(err); res.writeHead(500); res.end("error"); },
        onError(err) { if (!(err instanceof NotFound)) console.error(err); },
      });
    } catch (err) { console.error(err); res.writeHead(500); res.end("error"); }
  });
}).listen(Number(process.env.PORT ?? 3102), "127.0.0.1", () => console.log("proof B ready"));
