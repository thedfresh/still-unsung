import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "@/lib/data/addresses";
import { pathFor } from "@/lib/data/addresses/paths";
import { pagesWithContent } from "@/lib/data/menu";
import { getShowMarkdown, getSongMarkdown } from "@/lib/data/public/markdown-copies";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { canonicalUrl } from "@/lib/markdown/copy-ends";
import { llmsText } from "@/lib/markdown/llms-txt";
import { siteOriginFromHeaders } from "@/lib/site-url";
import { PAGE_CACHE } from "@/public-server/render";
import { fetchHeaders } from "@/public-server/request-context";

/** The address of the llms.txt file. */
export const LLMS_PATH = "/llms.txt";

const MARKDOWN = "text/markdown; charset=utf-8";
const PLAIN = "text/plain; charset=utf-8";

/** `/shows/<slug>.md` and `/songs/<slug>.md`: the family, and the slug of the page that the copy copies. */
const COPY_PATH = /^\/(shows|songs)\/([^/]+)\.md$/;

/** The kinds that have a markdown copy, by the family of their address. */
const COPIED = { shows: "Show", songs: "Work" } as const;

function send(req: IncomingMessage, res: ServerResponse, status: number, type: string, body: string, headers: Record<string, string>): void {
  res.writeHead(status, { ...headers, "Content-Type": type, "Cache-Control": PAGE_CACHE, "Content-Length": String(Buffer.byteLength(body)) });
  res.end(req.method === "HEAD" ? undefined : body);
}

/** The copy of the public record of a kind at a slug, or null. */
async function copyOf(kind: "Show" | "Work", slug: string, origin: string): Promise<string | null> {
  if (kind === "Show") {
    const show = await getPublicShow(slug);
    return show && getShowMarkdown(show, origin);
  }
  const work = await getPublicWorkPage(slug);
  return work && getSongMarkdown(work, origin);
}

/**
 * Answer `/llms.txt` or a markdown copy of a show or a song (HSA-654); false for any other path.
 * A copy is not in the sitemap: it says `noindex` and names the HTML page as canonical. A path
 * that is no public record is a 404 here too; an old address forwards to the new copy.
 */
export async function answerMarkdown(path: string, req: IncomingMessage, res: ServerResponse, headers: Record<string, string>): Promise<boolean> {
  const origin = siteOriginFromHeaders(fetchHeaders(req.headers));
  if (path === LLMS_PATH) {
    send(req, res, 200, PLAIN, llmsText(origin, (await pagesWithContent()).paths), headers);
    return true;
  }
  const match = COPY_PATH.exec(path);
  if (!match) return false;
  const kind = COPIED[match[1] as keyof typeof COPIED];
  const page = `/${match[1]}/${match[2]}`;
  const answer = await resolve(page);
  if (answer.type === "redirect" && answer.status === 301) {
    // One hop: the new address must be a record of the same kind, else the copy does not exist.
    const target = await resolve(answer.to);
    if (target.type === "record" && target.kind === kind) {
      res.writeHead(301, { ...headers, Location: `${answer.to}.md`, "Cache-Control": PAGE_CACHE });
      res.end();
      return true;
    }
  }
  const text = answer.type === "record" && answer.kind === kind ? await copyOf(kind, match[2], origin) : null;
  if (text === null) {
    send(req, res, 404, PLAIN, "Not found.\n", { ...headers, "X-Robots-Tag": "noindex" });
    return true;
  }
  const canonical = canonicalUrl(origin, pathFor(kind, match[2]) ?? page);
  send(req, res, 200, MARKDOWN, text, { ...headers, "X-Robots-Tag": "noindex", Link: `<${canonical}>; rel="canonical"` });
  return true;
}
