// The script files of a page's HTML, for `measure.ts` (HSA-606). No imports, so Node can load it.

/**
 * The script files a page loads: each `<script src>` and each `<link rel="modulepreload">`, once
 * each, in the order of the page. An inline script has no file: its bytes are in the HTML.
 */
export function scriptAddresses(html: string): string[] {
  const found = new Set<string>();
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const src = tag.startsWith("<script") ? /\bsrc="([^"]+)"/.exec(tag)?.[1] : /\brel="modulepreload"/.test(tag) ? /\bhref="([^"]+)"/.exec(tag)?.[1] : undefined;
    if (src) found.add(src.replaceAll("&amp;", "&"));
  }
  return [...found];
}

/**
 * The files a module script imports with a static `import` or `export … from` (HSA-619): the
 * browser loads them before the module runs, so a page loads them too. Only addresses of files
 * (`./`, `../` or `/`); a dynamic `import()` loads later, if at all, and does not count.
 */
export function moduleImports(code: string): string[] {
  const found = new Set<string>();
  for (const [, address] of code.matchAll(/\b(?:import|export)\s*(?:[\w$*{}\s,]*?\bfrom\s*)?["']((?:\.{1,2}\/|\/)[^"']+)["']/g)) found.add(address);
  return [...found];
}

/**
 * Every script file a page loads (HSA-619): the page's own (`scriptAddresses`) and, through
 * `read`, each file they import, and theirs, once each. `read` gives a file's code by its full address.
 */
export async function allScriptFiles(html: string, pageUrl: string, read: (url: string) => Promise<string>): Promise<string[]> {
  const queue = scriptAddresses(html).map((address) => new URL(address, pageUrl).href);
  const found = new Set<string>();
  while (queue.length > 0) {
    const url = queue.shift()!;
    if (found.has(url)) continue;
    found.add(url);
    if (new URL(url).pathname.endsWith(".js")) for (const imported of moduleImports(await read(url))) queue.push(new URL(imported, url).href);
  }
  return [...found];
}
