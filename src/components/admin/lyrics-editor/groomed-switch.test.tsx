import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { markClass } from "@/components/admin/drafts/marks";
import type { LyricsDoc } from "@/lib/lyrics/draft";
import { GroomedSwitch } from "./groomed-switch";

// HSA-529: the curator's "Lyrics groomed" switch on the lyric page (item 192). Invented work.

afterEach(cleanup);

const base: LyricsDoc = { workId: 50, workRev: 2, displayKey: null, lyricsGroomed: false, versions: [], passages: [], variants: [], panels: {}, seq: 0 };

function Harness({ start = base }: { start?: LyricsDoc }) {
  const [doc, setDoc] = useState(start);
  return <GroomedSwitch doc={doc} base={base} update={(change) => setDoc(change)} />;
}

const toggle = () => screen.getByRole("switch", { name: "Lyrics groomed" }) as HTMLInputElement;

describe("GroomedSwitch", () => {
  it("is a plain switch in the work's facts that puts the mark into the draft; a changed mark has the changed fill", () => {
    render(<Harness />);
    expect(screen.getByRole("heading", { name: "About these lyrics" })).toBeTruthy();
    expect(toggle().checked).toBe(false);
    expect(toggle().closest("label")?.className).not.toContain(markClass("changed"));
    fireEvent.click(toggle());
    expect(toggle().checked).toBe(true);
    expect(toggle().closest("label")?.className).toContain(markClass("changed"));
    fireEvent.click(toggle());
    expect(toggle().checked).toBe(false);
  });

  it("reads a draft kept before the mark existed as the stored value", () => {
    render(<Harness start={{ ...base, lyricsGroomed: undefined }} />);
    expect(toggle().checked).toBe(false);
  });
});
