import { LICENSE_TEXT, LICENSE_URL, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";
import { TAPES_WANTED_DESCRIPTION, TAPES_WANTED_TITLE } from "@/lib/data/wording/tapes-wanted";
import { canonicalUrl } from "@/lib/markdown/copy-ends";

/** The address of the tapes-wanted page: `pagesWithContent` never lists it, so it is never filtered. */
const TAPES_WANTED_PATH = "/tapes-wanted";

/** The key pages of `/llms.txt`, in order, each with its one line. A page with no content is left out (but `TAPES_WANTED_PATH`). */
export const LLMS_PAGES: readonly { path: string; label: string; line: string }[] = [
  { path: "/shows", label: "Shows", line: "Every known show, with its date, place and band. Each show page holds the setlist, who played, the recordings and the sources." },
  { path: "/songs", label: "Songs", line: "Every song, with its credits and the list of the shows where it was played." },
  { path: "/places", label: "Places", line: "The places where shows took place, with the shows at each." },
  { path: "/bands", label: "Bands", line: "The bands that played with Robert Hunter, with their shows." },
  { path: "/tapes-wanted", label: TAPES_WANTED_TITLE, line: TAPES_WANTED_DESCRIPTION },
  { path: "/about", label: "About", line: "What the archive is and how it is made." },
  { path: "/credits", label: "Credits and rights", line: "The license, the credits and how to cite the archive." },
];

/**
 * The text of `/llms.txt` (HSA-654): what the archive is, its license, the key pages with one line
 * each, and the markdown copies (a show's or a song's address with `.md` at the end). `paths` are
 * the pages that have real content (`pagesWithContent`).
 */
export function llmsText(origin: string, paths: ReadonlySet<string>): string {
  const pages = LLMS_PAGES.filter((page) => page.path === TAPES_WANTED_PATH || paths.has(page.path)).map((page) => `- [${page.label}](${canonicalUrl(origin, page.path)}): ${page.line}`);
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}: Robert Hunter's shows, setlists and songs, with the sources for each fact. The counts are provisional.`,
    "",
    `The archive is under [${LICENSE_TEXT}](${LICENSE_URL}). Give credit and cite the page you use. The site shows no full lyrics.`,
    "",
    "Each show page and each song page has a copy in markdown: add `.md` to its address, for example `/songs/ripple.md`. The copy names the page to cite.",
    "",
    "## Key pages",
    "",
    ...pages,
    "",
  ].join("\n");
}
