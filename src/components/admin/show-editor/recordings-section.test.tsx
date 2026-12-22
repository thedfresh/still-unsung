import "@/components/admin/editor-edge-mocks";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { EditRecording } from "@/lib/shows/edit-types";
import { editShowData } from "@/lib/shows/test-objects";
import { countLine, openShow } from "./show-editor-screen";

// A video's ID in a recording's Details: typed as it is, and taken out of a whole address when the
// curator pastes it or leaves the field. Invented data only.

afterEach(cleanup);
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
});

const RECORDING: EditRecording = {
  id: 9,
  rev: 1,
  recordingTypeId: 1,
  taper: null,
  lengthMinutes: 80,
  inCirculation: true,
  featured: false,
  featuredText: null,
  source: null,
  recommended: false,
  showPlayer: false,
  citedAt: [],
  evidenceOf: 0,
  publicMark: true,
  pageText: "",
};

function openDetails() {
  openShow(
    editShowData({
      status: "TOOK_PLACE",
      recordings: [{ id: 9, label: "Invented recording" }],
      recordingRows: [RECORDING],
      linkSystems: [{ id: 5, label: "YouTube" }, { id: 6, label: "Vimeo" }],
      panels: { "rec-9": { entityId: 9, notes: [], mentions: [], citations: [], externalIds: [], facts: { links: [], changes: [] } } },
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: /^Details.*(SBD|recording)/i }));
}

const field = (label: string) => screen.getByRole<HTMLInputElement>("textbox", { name: new RegExp(`^${label} of `) });
const paste = (label: string, text: string) => fireEvent.paste(field(label), { clipboardData: { getData: () => text } });

describe("a video's ID in a recording's Details", () => {
  it("is taken out of a pasted address, and each field counts as a change", () => {
    openDetails();
    paste("Vimeo ID", "https://vimeo.com/123456789");
    expect(field("Vimeo ID").value).toBe("123456789");
    paste("YouTube ID", "https://youtu.be/abc-DEF_123?si=y");
    expect(field("YouTube ID").value).toBe("abc-DEF_123");
    expect(countLine()).toBe("2 unsaved changes");
  });

  it("stays as typed until the curator leaves the field", () => {
    openDetails();
    const address = "https://vimeo.com/123456789?share=copy";
    fireEvent.change(field("Vimeo ID"), { target: { value: address } });
    expect(field("Vimeo ID").value).toBe(address);
    fireEvent.blur(field("Vimeo ID"));
    expect(field("Vimeo ID").value).toBe("123456789");
  });

  it("is not taken from an address of the other site", () => {
    openDetails();
    fireEvent.change(field("Vimeo ID"), { target: { value: "https://youtu.be/abc-DEF_123" } });
    fireEvent.blur(field("Vimeo ID"));
    expect(field("Vimeo ID").value).toBe("https://youtu.be/abc-DEF_123");
  });
});
