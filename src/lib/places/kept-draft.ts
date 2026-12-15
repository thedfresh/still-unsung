/**
 * A place draft kept on the server before the names held their own notes and citations has names
 * with no `notes` or `citations` list (HSA-245). Fill both with `[]` when the draft is loaded, so
 * the editor never reads a list that is not there. Both the draft's `base` and its `work` are
 * filled, so a draft that did not change still compares equal to its base. Pure: no database,
 * no React. Anything that is not a kept draft with names comes back as it came. A draft kept
 * before the main name (HSA-549) gets no mark (`mainNameId: null`).
 */

function filledNames(draft: unknown): unknown {
  if (draft === null || typeof draft !== "object") return draft;
  const names = (draft as { names?: unknown }).names;
  if (!Array.isArray(names)) return draft;
  return {
    ...draft,
    // A draft kept before the main name (item 194) has no mark: no mark is the latest name, as then.
    mainNameId: (draft as { mainNameId?: unknown }).mainNameId ?? null,
    names: names.map((row) => (row !== null && typeof row === "object" ? { ...row, notes: (row as { notes?: unknown }).notes ?? [], citations: (row as { citations?: unknown }).citations ?? [] } : row)),
  };
}

/** The kept place draft, with `[]` for the notes and citations a name lacks. */
export function keptPlaceDraft(kept: unknown): unknown {
  if (kept === null || typeof kept !== "object") return kept;
  const value = kept as { base?: unknown; work?: unknown };
  return { ...kept, ...(value.base === undefined ? {} : { base: filledNames(value.base) }), ...(value.work === undefined ? {} : { work: filledNames(value.work) }) };
}
