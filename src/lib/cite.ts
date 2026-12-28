/** The words of the citation line: the page's own title and canonical address, and the access date as a day. */
export function citeWords(page: { title: string; url: string; accessed: Date }): { title: string; url: string; accessed: string } {
  return { title: page.title, url: page.url, accessed: page.accessed.toISOString().slice(0, 10) };
}

/** A page's last change as a day: the ISO form the structured data's `dateModified` holds, and the words a reader sees. UTC. */
export function lastChanged(updatedAt: Date): { iso: string; text: string } {
  const text = updatedAt.toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
  return { iso: updatedAt.toISOString().slice(0, 10), text };
}

/**
 * The words of the "Cite this page" block: one line (the page's title, the site's name, the day of
 * the last change) and the text the Copy button copies, which adds the canonical address. The
 * address tells two pages with the same title apart.
 */
export function citeBlockWords(page: { title: string; url: string; updatedAt: Date; siteName: string }): {
  citation: string;
  copyText: string;
  url: string;
  changed: { iso: string; text: string };
} {
  const changed = lastChanged(page.updatedAt);
  const citation = `“${page.title}”, ${page.siteName}. Last changed ${changed.text}.`;
  return { citation, copyText: `${citation} ${page.url}`, url: page.url, changed };
}
