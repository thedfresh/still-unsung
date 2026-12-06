import type { AuthorFilter, ChangeAuthor } from "@/lib/changes/authors";

/**
 * Who made a change, in words, for the show editor's History tab (HSA-357): "you", "an agent",
 * "the import", or another admin by email. The filter's labels are here too. Pure: no database.
 */
export function authorWords(author: ChangeAuthor, email: string | null): string {
  if (author === "you") return "you";
  if (author === "agent") return "an agent";
  if (author === "import") return "the import";
  return email ?? "another admin";
}

/** The label of each choice of the "Made by" filter. */
export const AUTHOR_FILTER_LABELS: Record<AuthorFilter, string> = {
  all: "Anyone",
  you: "You",
  agent: "An agent",
  import: "The import",
};
