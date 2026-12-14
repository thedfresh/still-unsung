/**
 * A person's roles in the archive (HSA-532): what the person's links say the person did. Pure: the
 * words and the order. Which links give each role is in `src/lib/data/people/roles.ts`.
 */
export const PERSON_ROLES = ["musician", "singer", "writer", "author", "taper", "contributor"] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];

/** The words of a role on a chip ("Tapers"); the row uses the role's own name ("taper"). */
export const PERSON_ROLE_PLURALS: Record<PersonRole, string> = {
  musician: "Musicians",
  singer: "Singers",
  writer: "Writers",
  author: "Authors",
  taper: "Tapers",
  contributor: "Contributors",
};
