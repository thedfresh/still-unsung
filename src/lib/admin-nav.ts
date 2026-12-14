/**
 * Every admin page, in one list, sorted into the items of the rail (HSA-502). The rail, the header
 * breadcrumb and the settings list read it, so a new page is one new entry. A job is one item of
 * the rail.
 */
export type AdminJobId = "shows" | "works" | "people" | "bands" | "places" | "sources" | "changes" | "settings";

export interface AdminJob {
  id: AdminJobId;
  label: string;
  /** Where the rail item goes. */
  href: string;
  /** The rail item sits at the foot of the rail, apart from the others. */
  foot?: boolean;
}

/** The items of the rail, in order. Each record type has its own index; Settings is at the foot. */
export const ADMIN_JOBS: readonly AdminJob[] = [
  { id: "shows", label: "Shows", href: "/admin/shows" },
  { id: "works", label: "Songs", href: "/admin/works" },
  { id: "people", label: "People", href: "/admin/people" },
  { id: "bands", label: "Bands", href: "/admin/bands" },
  { id: "places", label: "Places", href: "/admin/places" },
  { id: "sources", label: "Sources", href: "/admin/sources" },
  { id: "changes", label: "Changes", href: "/admin/changes" },
  { id: "settings", label: "Settings", href: "/admin/settings", foot: true },
];

export interface AdminNavItem {
  href: string;
  label: string;
  /** One plain sentence about the page. */
  purpose: string;
  job: AdminJobId;
}

export const ADMIN_NAV: readonly AdminNavItem[] = [
  { href: "/admin/shows", label: "Shows", purpose: "Find a show and edit its sets and segments.", job: "shows" },
  { href: "/admin/works", label: "Songs", purpose: "Songs and other works, with their other names.", job: "works" },
  { href: "/admin/people", label: "People", purpose: "Musicians, authors and contributors.", job: "people" },
  { href: "/admin/bands", label: "Bands", purpose: "The bands that played the shows.", job: "bands" },
  { href: "/admin/places", label: "Places", purpose: "Venues and other places, with their names.", job: "places" },
  { href: "/admin/sources", label: "Sources", purpose: "Books, albums, recordings and other sources that records cite.", job: "sources" },
  { href: "/admin/changes", label: "Changes", purpose: "The log of every saved change, newest first.", job: "changes" },
  { href: "/admin/changes/pending", label: "Open previews", purpose: "Changes an agent proposed and nobody applied yet.", job: "changes" },
  { href: "/admin/changes/drafts", label: "Drafts", purpose: "The unsaved work that you kept, to open or discard.", job: "changes" },
  { href: "/admin/rules", label: "Save rules", purpose: "Every save rule over the whole database, with the records that break it. It runs when you ask.", job: "changes" },
  { href: "/admin/lists", label: "Lists", purpose: "Short lists that other records pick from: set types, instruments and more.", job: "settings" },
  { href: "/admin/users", label: "Users", purpose: "Who can sign in, and with which role.", job: "settings" },
  { href: "/admin/tokens", label: "Agent tokens", purpose: "The access tokens of the agents.", job: "settings" },
  { href: "/admin/import-rules", label: "Import rules", purpose: "The rules an agent follows when it imports.", job: "settings" },
  { href: "/admin/design", label: "Design", purpose: "The colors, type and parts that the site uses.", job: "settings" },
  { href: "/admin/account", label: "Your account", purpose: "Add a passkey, or sign out.", job: "settings" },
];

/**
 * The old addresses of the admin and where they go now (HSA-502): Home opens Shows, and the
 * Catalogue step opens the first catalogue index. Their pages forward with `AdminForward`.
 */
export const ADMIN_FORWARDS: ReadonlyArray<{ source: string; destination: string }> = [
  { source: "/admin", destination: "/admin/shows" },
  { source: "/admin/catalogue", destination: "/admin/works" },
];

/**
 * The job that a path belongs to: the rail marks it. The longest matching page wins. A path that
 * no listed page owns belongs to no job (null): the rail marks nothing.
 */
export function adminJobOf(pathname: string): AdminJobId | null {
  if (pathname === "/admin/settings") return "settings";
  const hit = [...ADMIN_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  return hit ? hit.job : null;
}

export function adminJob(id: AdminJobId): AdminJob {
  return ADMIN_JOBS.find((job) => job.id === id)!;
}
