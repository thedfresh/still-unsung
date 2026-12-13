import type { Choice } from "@/lib/records/edit-types";

/** The read of a list of choices (outside systems, reference kinds): by position, then ID. */
export const byPosition = { orderBy: [{ position: "asc" as const }, { id: "asc" as const }], select: { id: true as const, name: true as const } };

/** Rows of a choice list as choices. */
export const choices = (rows: Array<{ id: number; name: string }>): Choice[] => rows.map((row) => ({ id: row.id, label: row.name }));
