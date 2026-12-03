import { Prisma } from "@/generated/prisma/client";
import { FOLD_FROM, FOLD_TO, foldName } from "@/lib/fold-name";

/**
 * The in-memory form of the name rule, for a list that holds its rows already (a page's own
 * search box over a list it has read): true when any of the names holds the text, folded. An empty
 * text holds in every name list. `matchNames` (`names.ts`) is the form that reads the database.
 */
export function holdsName(names: readonly (string | null | undefined)[], text: string): boolean {
  const needle = foldName(text);
  return needle === "" || names.some((name) => name != null && foldName(name).includes(needle));
}

/**
 * The SQL form of `foldName` (`src/lib/fold-name.ts`): lower case, no accents, only letters and
 * digits. It reads the same letter table, so the two folds agree. `name` is a SQL expression.
 */
export function foldSql(name: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`regexp_replace(translate(lower(${name}), ${FOLD_FROM}, ${FOLD_TO}), '[^a-z0-9]', '', 'g')`;
}
