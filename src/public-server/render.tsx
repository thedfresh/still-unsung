import type { ServerResponse } from "node:http";
import { Writable } from "node:stream";
import type { ReactElement } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { ERROR_PAGE_WORDS, ErrorBody } from "@/components/ui/error-body";
import { SITE_NAME } from "@/lib/site-config";
import { PlainDocument } from "@/public-server/plain-document";

/**
 * A proxy never keeps a page, and a browser asks the server again on every visit (CONVENTIONS
 * section 5). No `no-store`: it would bar the page from the browser's back-forward cache, so Back
 * would load the page again and lose the reader's place. A page with a part the plain server
 * stores itself (`stored-parts.ts`) goes out with the same header.
 */
export const PAGE_CACHE = "private, no-cache, max-age=0, must-revalidate";

const HTML = "text/html; charset=utf-8";

/**
 * Render a page whole: it resolves only when every part is ready, so the HTML is complete without
 * JavaScript, for a reader and a search engine alike.
 * Rejects with the first error of the render: then the caller answers (a forward to Next.js, or
 * the 500 page).
 */
export function renderPage(page: ReactElement): Promise<Buffer> {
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
        const chunks: Buffer[] = [];
        const sink = new Writable({
          write(chunk: Buffer | string, _encoding, done) {
            chunks.push(Buffer.from(chunk));
            done();
          },
          final(done) {
            resolve(Buffer.concat(chunks));
            done();
          },
        });
        stream.pipe(sink);
      },
    });
  });
}

/** Send a page's finished HTML with status 200. */
export function sendPageHtml(res: ServerResponse, html: Buffer, headers: Record<string, string>): void {
  res.writeHead(200, { ...headers, "Content-Type": HTML, "Cache-Control": PAGE_CACHE, "Content-Length": String(html.length) });
  res.end(html);
}

/** Render a page whole (`renderPage`) and send it. Rejects before anything is sent when the render fails. */
export async function sendPage(res: ServerResponse, page: ReactElement, headers: Record<string, string>): Promise<void> {
  sendPageHtml(res, await renderPage(page), headers);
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
