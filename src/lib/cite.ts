/** The words of the citation line: the page's own title and canonical address, and the access date as a day. */
export function citeWords(page: { title: string; url: string; accessed: Date }): { title: string; url: string; accessed: string } {
  return { title: page.title, url: page.url, accessed: page.accessed.toISOString().slice(0, 10) };
}
