import { HAS_RECORDING } from "@/lib/data/wording/shows";

/** The headphones drawing: the shows page's rows draw it once for the list (`show-rows.tsx`); `rec-mark` in `globals.css` holds the same path. */
export const RECORDING_PATH = "M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3";

/**
 * The small headphones mark of a show with a public recording (HSA-585), in the band's ink. The
 * drawing is one CSS mask (`rec-mark`), so a year page of a hundred cards does not repeat it.
 */
export function RecordingMark() {
  return <span role="img" aria-label={HAS_RECORDING} title={HAS_RECORDING} data-has-recording="" className="rec-mark" />;
}
