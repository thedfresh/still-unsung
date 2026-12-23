// The loading bar of the plain public server (HSA-619): a thin dark-gold bar across the top of the
// screen from the moment a reader opens another page until that page replaces this one: a tap on a
// link, a form sent, or a script that loads a page (the search box). It only watches: it never stops or changes the move, and the browser loads the next page
// as usual. With no script there is no bar, and links work the same. Its browser entry is
// `loading-bar-start.ts`. No imports: the build requires that bundle to be one small file.

/** What a click tells: the button, the keys held, and whether a script already handled it. */
export interface Click {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

/** The parts of the link clicked that decide where it goes. */
export interface ClickedLink {
  href: string;
  target: string;
  download: boolean;
}

/**
 * Whether a click on `link` loads another page of this site in this tab, so the bar shows: a plain
 * left click with no keys held, not handled by a script, to this site, with no `target`, not a
 * download, and not a `#` link inside this page.
 */
export function startsPageLoad(click: Click, link: ClickedLink, here: URL): boolean {
  if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey || click.defaultPrevented) return false;
  if ((link.target && link.target !== "_self") || link.download) return false;
  let to: URL;
  try {
    to = new URL(link.href, here);
  } catch {
    return false;
  }
  if (to.origin !== here.origin) return false;
  const samePage = to.pathname === here.pathname && to.search === here.search;
  return !(samePage && to.hash !== "");
}

/** Whether sending a form loads another page of this site in this tab: the search box's Enter. */
export function formStartsPageLoad(event: { defaultPrevented: boolean }, form: { action: string; target: string }, here: URL): boolean {
  if (event.defaultPrevented || (form.target && form.target !== "_self")) return false;
  try {
    return new URL(form.action, here).origin === here.origin;
  } catch {
    return false;
  }
}

/** The bar's element id: one bar a page. */
export const BAR_ID = "page-loading-bar";

/** How long the bar takes to grow most of the way. It slows as it grows, and never fills. */
const GROW_MS = 10_000;

/** Show the bar: still and full width when the reader asks for less motion, otherwise growing slowly. */
export function showBar(doc: Document, reduceMotion: boolean): HTMLElement {
  doc.getElementById(BAR_ID)?.remove();
  const bar = doc.createElement("div");
  bar.id = BAR_ID;
  bar.setAttribute("aria-hidden", "true");
  const style = bar.style;
  style.position = "fixed";
  style.top = "0";
  style.left = "0";
  style.right = "0";
  style.height = "3px";
  style.zIndex = "2147483647";
  style.pointerEvents = "none";
  style.background = "var(--color-gold-darker)";
  style.transformOrigin = "left";
  style.transform = reduceMotion ? "none" : "scaleX(0.08)";
  doc.body.append(bar);
  if (!reduceMotion) {
    // Read the layout once, so the browser draws the start width before it grows.
    void bar.offsetWidth;
    style.transition = `transform ${GROW_MS}ms cubic-bezier(0.1, 0.7, 0.2, 1)`;
    style.transform = "scaleX(0.9)";
  }
  return bar;
}

/** Remove the bar: a page that comes back from the back and forward cache shows none. */
export function clearBar(doc: Document): void {
  doc.getElementById(BAR_ID)?.remove();
}

/**
 * Watch this page and show the bar for each move to another page: a link click, a form sent, and
 * the "pageloadstart" event of a script that loads a page (`pageLoads` in `page-address.ts`).
 */
export function watchLinks(win: Window): void {
  const doc = win.document;
  const show = () => showBar(doc, win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  // The bubble phase: a script that handles a link itself (it calls `preventDefault`) has run.
  doc.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(link instanceof HTMLAnchorElement)) return;
    const clicked = { href: link.href, target: link.target, download: link.hasAttribute("download") };
    if (!startsPageLoad(event, clicked, new URL(win.location.href))) return;
    show();
  });
  doc.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const sent = { action: form.getAttribute("action") ?? "", target: form.getAttribute("target") ?? "" };
    if (formStartsPageLoad(event, sent, new URL(win.location.href))) show();
  });
  win.addEventListener("pageloadstart", show);
  win.addEventListener("pageshow", () => clearBar(doc));
}
