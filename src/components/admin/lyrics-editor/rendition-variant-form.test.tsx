import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RenditionVariantForm as FormData } from "@/lib/data/lyrics/rendition-variant";
import { ROW_NEEDS_VERSION_WORDS } from "@/lib/data/wording/rendition-variant";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";

// HSA-471: the "Make a variant" form on the lyric page, moved from the browser test. The server
// actions are plain functions here. What the save writes is tested in
// tests/db/rendition-to-variant.test.ts.

const actions = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
vi.mock("@/app/admin/(frame)/lyrics/rendition-variant-action", () => ({
  renditionVariantFormAction: actions.read,
  renditionToVariantAction: actions.save,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));

import { RenditionVariantForm } from "./rendition-variant-form";

beforeEach(() => {
  actions.read.mockReset();
  actions.save.mockReset();
  actions.save.mockResolvedValue({ ok: true, data: { status: "saved" } });
});
afterEach(cleanup);

const formData = (over: Partial<FormData> = {}): FormData => ({
  renditionId: 5,
  row: "1981-03-14 · Test Band · set 1, row 2",
  description: "sings verse 2 another way",
  time: null,
  facts: [{ label: "Wording", value: "line one of verse 2, changed" }],
  moves: { citations: 0, notes: 0, mentions: 0 },
  rowVersion: { id: 100, name: "Book text" },
  versionChoices: [{ id: 100, name: "Book text" }],
  instead: [],
  brokenLinks: { intro: "", items: [] },
  ...over,
});

async function open(data: FormData, over: Partial<Parameters<typeof RenditionVariantForm>[0]> = {}) {
  actions.read.mockResolvedValue({ ok: true, data });
  const onClose = vi.fn();
  const view = render(<RenditionVariantForm renditionId={5} evidence={OWN_KNOWLEDGE} setEvidence={() => {}} recent={[]} unsaved={false} onClose={onClose} {...over} />);
  await view.findByText("1981-03-14 · Test Band · set 1, row 2");
  return { ...view, onClose };
}

describe("RenditionVariantForm", () => {
  it("opens filled in: the row's version, the rendition's description and the facts that go to the variant", async () => {
    const { getByText, getByRole } = await open(formData());
    expect(getByText("Of the version: Book text")).toBeTruthy();
    expect((getByRole("textbox", { name: "Description" }) as HTMLTextAreaElement).value).toBe("sings verse 2 another way");
    expect(getByText("line one of verse 2, changed")).toBeTruthy();
    expect(getByRole("button", { name: "Make the variant" })).toBeTruthy();
  });

  it("saves a new variant with its name and description, and closes", async () => {
    const { getByRole, onClose } = await open(formData());
    fireEvent.change(getByRole("textbox", { name: "Name" }), { target: { value: "Test change" } });
    fireEvent.click(getByRole("button", { name: "Make the variant" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(actions.save).toHaveBeenCalledWith(expect.objectContaining({ renditionId: 5, name: "Test change", description: "sings verse 2 another way" }));
  });

  it("a row with no words version chooses one; an existing variant of the same passage is used instead", async () => {
    const data = formData({ rowVersion: null, instead: [{ id: 9, name: "Test change", versionId: 100, refusal: null }] });
    const { getByRole, getByText, queryByRole } = await open(data);
    expect(getByText(ROW_NEEDS_VERSION_WORDS)).toBeTruthy();
    expect(queryByRole("button", { name: 'Use variant "Test change" instead' })).toBeNull();
    fireEvent.click(getByRole("button", { name: "Find words version" }));
    fireEvent.click(getByRole("option", { name: "Book text" }));
    fireEvent.click(getByRole("button", { name: 'Use variant "Test change" instead' }));
    expect(getByText('Uses the variant "Test change".')).toBeTruthy();
    fireEvent.click(getByRole("button", { name: 'Tick "Test change" and remove the rendition' }));
    await waitFor(() => expect(actions.save).toHaveBeenCalledWith(expect.objectContaining({ renditionId: 5, existingVariantId: 9, versionId: 100 })));
  });

  it("an existing variant that would lose the rendition's description is refused in words, with no button", async () => {
    const refusal = 'The variant "Test change" would lose its description of the rendition. "Make a new variant" keeps them.';
    const { getByText, queryByRole } = await open(formData({ instead: [{ id: 9, name: "Test change", versionId: 100, refusal }] }));
    expect(getByText(refusal)).toBeTruthy();
    expect(queryByRole("button", { name: 'Use variant "Test change" instead' })).toBeNull();
  });

  it("waits while the draft has unsaved changes, and Keep the rendition closes without a save", async () => {
    const { getByRole, getByText, onClose } = await open(formData(), { unsaved: true });
    expect(getByText(/The draft has unsaved changes/)).toBeTruthy();
    expect((getByRole("button", { name: "Make the variant" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(getByRole("button", { name: "Keep the rendition" }));
    expect(onClose).toHaveBeenCalled();
    expect(actions.save).not.toHaveBeenCalled();
  });
});
