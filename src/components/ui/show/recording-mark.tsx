import { HAS_RECORDING } from "@/lib/data/wording/shows";

/**
 * The small headphones mark of a show with a public recording (HSA-585), in the band's ink. The
 * drawing is one CSS mask (`rec-mark`), so a year page of a hundred cards does not repeat it.
 */
export function RecordingMark() {
  return <span role="img" aria-label={HAS_RECORDING} title={HAS_RECORDING} data-has-recording="" className="rec-mark" />;
}
