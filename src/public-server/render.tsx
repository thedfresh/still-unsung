import type { ServerResponse } from "node:http";
import type { ReactElement } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { ERROR_PAGE_WORDS, ErrorBody } from "@/components/ui/error-body";
import { SITE_NAME } from "@/lib/site-config";
import { PlainDocument } from "@/public-server/plain-document";

/** A page is read fresh on each request and never stored (CONVENTIONS section 5), as Next.js sends it. */
export const PAGE_CACHE = "private, no-cache, no-store, max-age=0, must-revalidate";

const HTML = "text/html; charset=utf-8";

/**
 * Render a page and send it whole: nothing goes out until every part is ready, so the HTML is
 * complete without JavaScript, for a reader and a search engine alike. Resolves when it is sent
 * (or the reader has left).
 * Rejects with the first error of the render, before anything is sent: then the caller answers
 * (a forward to Next.js, or the 500 page).
 */
export function sendPage(res: ServerResponse, page: ReactElement, headers: Record<string, string>): Promise<void> {
  return new Promise((resolve, reject) => {
    let failure: unknown = null;
    const stream = renderToPipeableStream(page, {
      // React moves a Suspense boundary over 12,800 bytes into a hidden block that a script reveals. Keep every boundary inline: a plain page needs no script to show content.
      progressiveChunkSize: Infinity,
      onError(error) {
        failure ??= error;
      },
      onShellError: reject,
      onAllReady() {
        // An error inside a Suspense boundary still ends here, with a fallback the browser would fill in. Without a script it never would.
        if (failure !== null) {
          stream.abort();
          reject(failure);
          return;
        }
        res.writeHead(200, { ...headers, "Content-Type": HTML, "Cache-Control": PAGE_CACHE });
        // "close" comes when the page is sent, and when the reader leaves first.
        res.on("close", () => resolve());
        stream.pipe(res);
      },
    });
  });
}

/** The last answer when even the 500 page cannot be drawn. */
const BARE_ERROR = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${ERROR_PAGE_WORDS.title} – ${SITE_NAME}</title></head><body><h1>${ERROR_PAGE_WORDS.title}</h1><p>${ERROR_PAGE_WORDS.text}</p></body></html>`;

/**
 * The 500 page in plain HTML: the words of Next.js's error page in the site frame, with an empty
 * main menu, because the menu reads the database and the database may be what failed. It shows
 * no error details. Drawn once, when the server starts.
 */
export function errorPageHtml(stylesheet: string): string {
  try {
    const html = renderToStaticMarkup(
      <PlainDocument metadata={{ title: `${ERROR_PAGE_WORDS.title} – ${SITE_NAME}`, robots: { index: false, follow: true } }} frame={{ stylesheet, nav: [] }} pathname="/">
        <ErrorBody title={ERROR_PAGE_WORDS.title}>
          <p className="text-body">{ERROR_PAGE_WORDS.text}</p>
        </ErrorBody>
      </PlainDocument>,
    );
    return html.startsWith("<!DOCTYPE") ? html : `<!DOCTYPE html>${html}`;
  } catch {
    return BARE_ERROR;
  }
}

/** Send a page of plain HTML with a status: the 500 and 502 pages. */
export function sendHtml(res: ServerResponse, status: number, html: string, headers: Record<string, string>): void {
  res.writeHead(status, { ...headers, "Content-Type": HTML, "Cache-Control": PAGE_CACHE });
  res.end(html);
}
