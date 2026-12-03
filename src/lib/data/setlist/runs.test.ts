import { describe, expect, it } from "vitest";
import { song } from "@/lib/shows/test-objects";
import { runs } from "./runs";

const ids = (list: { id: number }[][]) => list.map((run) => run.map((row) => row.id));

describe("runs", () => {
  it("cuts a flat list at each row that stops", () => {
    const a = song(1, "A", { joinsNext: true });
    const b = song(2, "B");
    const c = song(3, "C", { joinsNext: true });
    const d = song(4, "D", { joinsNext: true });
    const e = song(5, "E");
    expect(ids(runs([a, b, c, d, e]))).toEqual([[a.id, b.id], [c.id, d.id, e.id]]);
  });
});
