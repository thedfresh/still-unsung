import { JSDOM } from "jsdom";

/**
 * A whole page's HTML as a document, with every streamed part in its place. Next.js sends a
 * Suspense boundary's content after its fallback, in a hidden `<div id="S:n">`, and a script
 * moves it into the boundary (`$RC("B:n","S:n")`) or in place of a placeholder
 * (`$RS("S:n","P:n")`). This does the moves in order, as the browser does, so the document holds
 * what a reader sees.
 */
export function pageDocument(html: string): Document {
  const document = new JSDOM(html).window.document;
  const scripts = [...document.querySelectorAll("script:not([src])")].map((script) => script.textContent ?? "");
  for (const [, kind, first, second] of scripts.join("\n").matchAll(/\$R([CS])\("([A-Z]:[0-9a-z]+)","([A-Z]:[0-9a-z]+)"\)/g)) {
    if (kind === "C") fillBoundary(document, first, second);
    else fillPlaceholder(document, first, second);
  }
  return document;
}

/** Put the streamed segment's nodes in place of its placeholder template. */
function fillPlaceholder(document: Document, segmentId: string, placeholderId: string): void {
  const segment = document.getElementById(segmentId);
  const placeholder = document.getElementById(placeholderId);
  if (!segment || !placeholder) return;
  while (segment.firstChild) placeholder.parentNode?.insertBefore(segment.firstChild, placeholder);
  placeholder.remove();
  segment.remove();
}

/** Put the streamed segment's nodes in place of the boundary's fallback. */
function fillBoundary(document: Document, boundaryId: string, segmentId: string): void {
  const template = document.getElementById(boundaryId);
  const segment = document.getElementById(segmentId);
  if (!template || !segment) return;
  // The fallback runs from the template to the comment that closes the boundary.
  let depth = 0;
  let node = template.nextSibling;
  while (node) {
    if (node.nodeType === node.COMMENT_NODE) {
      const data = (node as Comment).data;
      if (data === "/$" && depth === 0) break;
      if (data === "/$") depth -= 1;
      else if (data.startsWith("$")) depth += 1;
    }
    const after: ChildNode | null = node.nextSibling;
    node.remove();
    node = after;
  }
  while (segment.firstChild) template.parentNode?.insertBefore(segment.firstChild, template);
  template.remove();
  segment.remove();
}

/** Remove every comment under a node: React's Suspense markers. */
function removeComments(root: Node): void {
  const walker = root.ownerDocument!.createTreeWalker(root, 128 /* NodeFilter.SHOW_COMMENT */);
  const comments: Node[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  for (const comment of comments) comment.parentNode?.removeChild(comment);
}

/**
 * The HTML inside `<main>`, without React's markers and any script that is not JSON-LD (Next.js's
 * own, and an island's props and bundle): what the reader gets, to compare two servers' pages. The
 * plain server's island element (`data-island`, which draws no box) gives way to its content.
 */
export function mainHtml(document: Document): string {
  const main = document.querySelector("main");
  if (!main) throw new Error("The page has no <main>.");
  const copy = main.cloneNode(true) as HTMLElement;
  removeComments(copy);
  for (const script of copy.querySelectorAll('script:not([type="application/ld+json"]), template')) script.remove();
  for (const island of copy.querySelectorAll("[data-island]")) island.replaceWith(...island.childNodes);
  return copy.innerHTML;
}

/** What the head says to a search engine and a shared link: the title and each `<meta>` and canonical line, and the page's JSON-LD blocks. */
export function headFacts(document: Document): { title: string | undefined; lines: string[]; jsonLd: string[] } {
  const meta = [...document.querySelectorAll("head meta[name], head meta[property]")]
    .map((tag) => `${tag.getAttribute("name") ?? tag.getAttribute("property")}=${tag.getAttribute("content")}`)
    .filter((line) => /^(description|robots|og:|twitter:)/.test(line));
  const canonical = [...document.querySelectorAll('head link[rel="canonical"]')].map((tag) => `canonical=${tag.getAttribute("href")}`);
  return {
    title: document.querySelector("head title")?.textContent ?? undefined,
    lines: [...meta, ...canonical].sort(),
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((script) => script.textContent ?? ""),
  };
}
