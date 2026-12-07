/**
 * Every admin page, in one list, sorted into jobs. The rail, the header breadcrumb, the admin home
 * and the job pages all read it, so a new page is one new entry. A job is one item of the rail.
 */
export type AdminJobId = "home" | "shows" | "catalogue" | "changes" | "settings";

export interface AdminJob {
  id: AdminJobId;
  label: string;
  /** Where the rail item goes. */
  href: string;
  /** The rail item sits at the foot of the rail, apart from the others. */
  foot?: boolean;
}

export const ADMIN_JOBS: readonly AdminJob[] = [
  { id: "home", label: "Home", href: "/admin" },
  { id: "shows", label: "Shows", href: "/admin/shows" },
  { id: "catalogue", label: "Catalogue", href: "/admin/catalogue" },
  { id: "changes", label: "Changes", href: "/admin/changes" },
  { id: "settings", label: "Settings", href: "/admin/settings", foot: true },
];

export interface AdminNavItem {
  href: string;
  label: string;
  /** One plain sentence for the admin home and the job pages. */
  purpose: string;
  job: Exclude<AdminJobId, "home">;
}

export const ADMIN_NAV: readonly AdminNavItem[] = [
  { href: "/admin/shows", label: "Shows", purpose: "Find a show and edit its sets and segments.", job: "shows" },
  { href: "/admin/works", label: "Works", purpose: "Songs and other works, with their other names.", job: "catalogue" },
  { href: "/admin/people", label: "People", purpose: "Musicians, authors and contributors.", job: "catalogue" },
  { href: "/admin/bands", label: "Bands", purpose: "The bands that played the shows.", job: "catalogue" },
  { href: "/admin/places", label: "Places", purpose: "Venues and other places, with their names.", job: "catalogue" },
  { href: "/admin/sources", label: "Sources", purpose: "Books, albums, recordings and other sources that records cite.", job: "catalogue" },
  { href: "/admin/lists", label: "Lists", purpose: "Short lists that other records pick from: set types, instruments and more.", job: "catalogue" },
  { href: "/admin/changes", label: "Changes", purpose: "The log of every saved change, newest first.", job: "changes" },
  { href: "/admin/changes/pending", label: "Open previews", purpose: "Changes an agent proposed and nobody applied yet.", job: "changes" },
  { href: "/admin/changes/drafts", label: "Drafts", purpose: "The unsaved work that you kept, to open or discard.", job: "changes" },
  { href: "/admin/rules", label: "Save rules", purpose: "Every save rule over the whole database, with the records that break it. It runs when you ask.", job: "changes" },
  { href: "/admin/users", label: "Users", purpose: "Who can sign in, and with which role.", job: "settings" },
  { href: "/admin/tokens", label: "Agent tokens", purpose: "The access tokens of the agents.", job: "settings" },
  { href: "/admin/import-rules", label: "Import rules", purpose: "The rules an agent follows when it imports.", job: "settings" },
  { href: "/admin/design", label: "Design", purpose: "The colors, type and parts that the site uses.", job: "settings" },
  { href: "/admin/account", label: "Your account", purpose: "Add a passkey, or sign out.", job: "settings" },
];

/**
 * The job that a path belongs to: the rail marks it. The longest matching page wins. A path that
 * no listed page owns belongs to no job (null): the rail marks nothing.
 */
export function adminJobOf(pathname: string): AdminJobId | null {
  if (pathname === "/admin" || pathname === "") return "home";
  if (pathname === "/admin/catalogue") return "catalogue";
  if (pathname === "/admin/settings") return "settings";
  const hit = [...ADMIN_NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  return hit ? hit.job : null;
}

export function adminJob(id: AdminJobId): AdminJob {
  return ADMIN_JOBS.find((job) => job.id === id)!;
}
