import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { PromotionForm } from "@/lib/data/lyrics/promote";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";
import { promotionProblems, type PromoteSource } from "@/lib/lyrics/promote";
import { planOf, rowChoicesOf, startChoices, type PromoteChoices } from "@/lib/lyrics/promote-flow";
import { PromoteReview } from "./promote-review";

// HSA-471: step 3 of the promote flow, moved from the browser test. Invented work: version 100
// sings verses one to three; variants 1 and 2 change verses one and two. Row 7 ticks both, rows 8
// and 9 tick only the first. The logic is tested in src/lib/lyrics; this tests what the step shows.

afterEach(cleanup);

// jsdom has no native dialog: the modal opens it with showModal and closes it with close.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

const [V1, V2, V3] = [11, 12, 13];
const tick = (id: number, variantId: number) => ({ id, rev: 1, variantId });
const source: PromoteSource = {
  workId: 50,
  workRev: 2,
  versionId: 100,
  places: [V1, V2, V3].map((passageId, i) => ({ passageId, wording: `line one of verse ${i + 1}`, startsStanza: true })),
  variants: [
    { id: 1, name: "First change", passages: [{ passageId: V1, change: "CHANGED", wording: "new verse one" }] },
    { id: 2, name: "Second change", passages: [{ passageId: V2, change: "CHANGED", wording: "new verse two" }] },
  ],
  rows: [
    { segmentId: 7, rev: 1, ticks: [tick(70, 1), tick(71, 2)] },
    { segmentId: 8, rev: 1, ticks: [tick(80, 1)] },
    { segmentId: 9, rev: 1, ticks: [tick(90, 1)] },
  ],
};
const form: PromotionForm = {
  source,
  version: { id: 100, name: "Book text" },
  standard: { id: 100, name: "Book text" },
  passageLabels: { [V1]: "verse 1", [V2]: "verse 2", [V3]: "verse 3" },
  variantNames: { "1": "First change", "2": "Second change" },
  rows: Object.fromEntries([7, 8, 9].map((id) => [String(id), { line: `1981-03-14 · Test Band · set 1, row ${id}`, href: `/admin/shows/1#segment-${id}` }])),
  suggested: [],
};

/** The review as the flow renders it: the choices are state, the problems come from the shared builder. */
function Review({ onSave = () => {} }: { onSave?: () => void }) {
  const [choices, setChoices] = useState<PromoteChoices>({ ...startChoices([1, 2], []), name: "Later words" });
  const plan = planOf(source, choices);
  const names = {
    passage: (id: number) => form.passageLabels[String(id)],
    variant: (id: number) => form.variantNames[String(id)],
    row: (id: number) => form.rows[String(id)].line,
  };
  const problems = promotionProblems(source, plan, { variantIds: [1, 2], version: { name: choices.name }, words: new Map(), choices: rowChoicesOf(plan, choices) }, names);
  return (
    <PromoteReview
      form={form}
      choices={choices}
      setChoices={(change) => setChoices(change)}
      plan={plan}
      names={names}
      locked={false}
      title="Test Song"
      problems={problems}
      evidence={OWN_KNOWLEDGE}
      setEvidence={() => {}}
      recent={[]}
      save={{ pending: false, messages: [], conflicts: [] }}
      joined={false}
      unused={[]}
      onBack={() => {}}
      onSave={onSave}
    />
  );
}

const radios = (root: HTMLElement, name: string | RegExp) => within(root).getAllByRole("radio", { name }) as HTMLInputElement[];

describe("PromoteReview", () => {
  it("lists the rows that move and the rows that tick only some, each left on the old version", () => {
    const { getByRole } = render(<Review />);
    expect(getByRole("heading", { name: "1 row will move to it" })).toBeTruthy();
    expect(within(getByRole("list", { name: "Rows that move" })).getAllByRole("link")).toHaveLength(1);
    expect(getByRole("heading", { name: "2 rows tick only some" })).toBeTruthy();
    for (const radio of radios(getByRole("list", { name: "Rows that tick only some" }), "Leave it on Book text")) expect(radio.checked).toBe(true);
  });

  it("Move all and Leave all set every partial row; Save waits for each rendition", () => {
    const onSave = vi.fn();
    const { getByRole } = render(<Review onSave={onSave} />);
    const partial = getByRole("list", { name: "Rows that tick only some" });
    const save = getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);

    fireEvent.click(getByRole("button", { name: "Move all" }));
    for (const radio of radios(partial, "Move it")) expect(radio.checked).toBe(true);
    expect(save.disabled).toBe(true);

    fireEvent.click(getByRole("button", { name: "Leave all" }));
    for (const radio of radios(partial, "Leave it on Book text")) expect(radio.checked).toBe(true);
    expect(save.disabled).toBe(false);

    fireEvent.click(getByRole("button", { name: "Move all" }));
    for (const box of within(partial).getAllByRole("textbox", { name: /^Rendition at verse 2/ })) fireEvent.change(box, { target: { value: "sang the old verse 2" } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("counts the rows that move by the choices", () => {
    const { getByRole, getByText } = render(<Review />);
    const partial = getByRole("list", { name: "Rows that tick only some" });
    fireEvent.click(radios(partial, "Move it")[0]);
    fireEvent.change(within(partial).getByRole("textbox", { name: /^Rendition at verse 2/ }), { target: { value: "sang the old verse 2" } });
    expect(getByText(/~ 2 rows move to it: the 1 that tick all, and 1 by your choice/)).toBeTruthy();
  });
});
