import { describe, expect, it } from "vitest";
import { decadeWords, TAPES_TITLE, TAPES_VIEW_LABELS, tapesRecordingCount, tapesSetlistWords, tapesShowCount, tapesTabCountEnd } from "./tapes-wanted";

// HSA-666: the words of the tapes page, "Hunter on tape".

describe("the tapes page's words", () => {
  it("names the page and its three views as the plan log does", () => {
    expect(TAPES_TITLE).toBe("Hunter on tape");
    expect(Object.values(TAPES_VIEW_LABELS)).toEqual(["Recordings", "Setlist, no recording", "No setlist or recording"]);
  });

  it("counts shows and recordings, with one or many", () => {
    expect(tapesShowCount(1)).toBe("1 show");
    expect(tapesShowCount(407)).toBe("407 shows");
    expect(tapesTabCountEnd(1)).toBe(" show");
    expect(tapesTabCountEnd(104)).toBe(" shows");
    expect(tapesRecordingCount(1)).toBe("1 recording");
    expect(tapesRecordingCount(2)).toBe("2 recordings");
    expect(decadeWords(1970)).toBe("1970s");
  });

  it("gives the song count, or says that no setlist is known", () => {
    expect(tapesSetlistWords(true, 11)).toBe("11 songs");
    expect(tapesSetlistWords(true, 1)).toBe("1 song");
    expect(tapesSetlistWords(true, 0)).toBe("No songs");
    expect(tapesSetlistWords(false, 0)).toBe("No setlist known");
  });
});
