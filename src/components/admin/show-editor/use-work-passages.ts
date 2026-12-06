"use client";

import { useEffect, useState } from "react";
import { versionVariantsAction, workPassagesAction } from "@/app/admin/picker-action";
import type { EditVersionLyrics, EditWorkPassages } from "@/lib/shows/edit-types";

/**
 * Read once for an ID, again when it changes: null while it is being read; `none` for no ID. A
 * read that fails leaves it null.
 */
function useReadFor<T>(id: number | null, read: (id: number) => Promise<{ ok: true; data: T } | { ok: false }>, none: T): T | null {
  const [found, setFound] = useState<{ id: number | null; data: T } | null>(null);
  useEffect(() => {
    if (id === null) return;
    let live = true;
    void read(id).then((result) => {
      if (live && result.ok) setFound({ id, data: result.data });
    });
    return () => {
      live = false;
    };
  }, [id, read]);
  if (id === null) return none;
  return found?.id === id ? found.data : null;
}

const NO_PASSAGES: EditWorkPassages = { passages: [], motifs: [] };
const readPassages = (workId: number) => workPassagesAction({ workId });

/**
 * The passages of the row's work and its motifs' labels (HSA-353, HSA-372, HSA-394), read when the
 * work changes, so a work picked in this session counts too. Null while they are being read; none
 * for a row with no work.
 */
export const useWorkPassages = (workId: number | null): EditWorkPassages | null => useReadFor(workId, readPassages, NO_PASSAGES);

const NO_VERSION: EditVersionLyrics = { variants: [], places: [] };
const readVersion = (versionId: number) => versionVariantsAction({ versionId });

/** The variants and places of the row's words version (HSA-372), read when it changes. Null while they are being read. */
export const useVersionLyrics = (versionId: number | null): EditVersionLyrics | null => useReadFor(versionId, readVersion, NO_VERSION);
