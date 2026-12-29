import { IMPORT_ACTOR_EMAIL } from "./import-actor";

/**
 * Who made a saved change, from the viewer's side (HSA-357): the viewer, an agent, the import, or
 * another admin. The import is its path or its admin user `IMPORT_ACTOR_EMAIL`, the same test as
 * Recent updates (`MADE_AFTER_IMPORT`). An agent is a user with the AGENT role. Pure: no database.
 */
export type ChangeAuthor = "you" | "agent" | "import" | "other";

/** The authors a list of changes can be filtered by; "all" keeps every change. */
export const AUTHOR_FILTERS = ["all", "you", "agent", "import"] as const;
export type AuthorFilter = (typeof AUTHOR_FILTERS)[number];

/** What a changeset tells about its maker. */
export interface ChangeMaker {
  path: string;
  userId: string;
  role: string;
  email: string | null;
}

export function changeAuthor(maker: ChangeMaker, viewerId: string): ChangeAuthor {
  if (maker.path === "IMPORT" || maker.email === IMPORT_ACTOR_EMAIL) return "import";
  if (maker.role === "AGENT") return "agent";
  return maker.userId === viewerId ? "you" : "other";
}

/** True when a change by `author` stays under the filter. */
export function authorMatches(author: ChangeAuthor, filter: AuthorFilter): boolean {
  return filter === "all" || filter === author;
}
