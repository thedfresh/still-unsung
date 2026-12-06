/**
 * The admin user the legacy import saves its reviewed actions as (HSA-329). A change by this user
 * is part of the import, never a later addition: "Recently added" on the homepage leaves it out
 * (`addedShowIds`, HSA-387). No imports, so the import loads it under Node.
 */
export const IMPORT_ACTOR_EMAIL = "legacy-import@import.invalid";
