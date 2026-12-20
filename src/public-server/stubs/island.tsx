// Stand-in for "@/components/ui/island" in the plain public server (HSA-606). An island is drawn
// as its own React root: its HTML in a marked element, its props as JSON after it, and the module
// script of its kind's browser bundle, which hydrates that element (`src/public-server/browser/`).
// The rest of the page stays plain HTML, and a page with no island loads no script.
import type { ComponentType, ReactNode } from "react";
import { preloadModule } from "react-dom";
import { prerenderToNodeStream } from "react-dom/static";
import type { IslandKind } from "@/components/ui/island";
import { jsonLdText } from "@/lib/json-ld";
import { currentRequest } from "@/public-server/request-context";

/** The attribute of the element an island hydrates; its value is the kind. */
export const ISLAND_ATTRIBUTE = "data-island";
/** The attribute of the JSON props after it. */
export const ISLAND_PROPS_ATTRIBUTE = "data-island-props";

/**
 * The HTML of an element as a root of its own, as the browser hydrates it: `useId` counts from
 * the island, not from its place in the page. It renders after the page's render has moved on.
 */
async function rootHtml(element: ReactNode): Promise<string> {
  const { prelude } = await prerenderToNodeStream(element);
  let html = "";
  for await (const chunk of prelude) html += chunk;
  return html;
}

/**
 * Mark a client component as an island of `kind`. The page draws it with its full HTML (it works
 * as links and text with no script); the browser bundle of its kind then hydrates it.
 */
export function island<P extends object>(kind: IslandKind, Component: ComponentType<P>): ComponentType<P> {
  async function Island(props: P) {
    const files = currentRequest()?.islands[kind] ?? [];
    const script = files[0];
    if (!script) throw new Error(`The plain public server has no browser bundle for the island "${kind}". Run npm run build:public.`);
    // Every file of the bundle, its shared chunks too, as `<link rel="modulepreload">` in the head
    // (HSA-619): the browser fetches them at once, not one after another as it finds each import.
    // React writes each address once a page, however many islands share it. Call before the first await.
    for (const file of files) preloadModule(file);
    const html = await rootHtml(<Component {...props} />);
    // `contents`: the marked element draws no box, so the page's layout is as on Next.js. It is a
    // `span`, not a `div`: an island may sit in a paragraph, and a `div` would close the paragraph.
    return (
      <>
        <span {...{ [ISLAND_ATTRIBUTE]: kind }} className="contents" dangerouslySetInnerHTML={{ __html: html }} />
        <script type="application/json" {...{ [ISLAND_PROPS_ATTRIBUTE]: kind }} dangerouslySetInnerHTML={{ __html: jsonLdText(props) }} />
        {/* A module script runs after the page is parsed; `defer` says so (React moves only an `async` script). */}
        <script type="module" defer src={script} />
      </>
    );
  }
  return Island as unknown as ComponentType<P>;
}
