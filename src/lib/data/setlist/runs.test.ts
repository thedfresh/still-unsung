import { describe, expect, it } from "vitest";
import { song } from "@/lib/shows/test-objects";
import { improvisedPieces } from "./pieces";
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

  it("gives one run for one row, and none for no rows", () => {
    const a = song(1, "A");
    expect(ids(runs([a]))).toEqual([[a.id]]);
    expect(runs([])).toEqual([]);
  });

  it("closes the last run when its last row still says it runs into the next", () => {
    const a = song(1, "A", { joinsNext: true });
    expect(ids(runs([a]))).toEqual([[a.id]]);
  });

  it("does not change its input", () => {
    const rows = [song(1, "A", { joinsNext: true }), song(2, "B")];
    const copy = structuredClone(rows);
    runs(rows);
    expect(rows).toEqual(copy);
  });

  it("keeps the eight joined rows of an alternating pair as one run (invented, after the 1980-02-04 shape)", () => {
    const rows = Array.from({ length: 8 }, (_, i) => song(i % 2 === 0 ? 1 : 2, i % 2 === 0 ? "Independence Day" : "Sugaree", { joinsNext: i < 7 }));
    const found = runs([song(9, "Opener"), ...rows, song(8, "Closer")]);
    expect(found.map((run) => run.length)).toEqual([1, 8, 1]);
  });
});

describe("improvisedPieces", () => {
  it("finds a work with spoken stretches and another song woven between, inside one run", () => {
    const rows = [song(1, "Opener"), song(2, "Piece", { delivery: "SUNG", joinsNext: true }), song(3, "Woven", { joinsNext: true }), song(2, "Piece", { delivery: "SPOKEN" })];
    const [piece] = improvisedPieces(rows);
    expect(piece.start).toBe(1);
    expect(piece.rows.map((row) => row.workTitle)).toEqual(["Piece", "Woven", "Piece"]);
    // The piece runs to the end of its run, so a song woven after the last stretch is in it.
    const longer = [
      song(2, "Piece", { delivery: "SUNG", joinsNext: true }),
      song(3, "Woven", { joinsNext: true }),
      song(2, "Piece", { delivery: "SPOKEN", joinsNext: true }),
      song(4, "Last"),
    ];
    expect(improvisedPieces(longer)[0].rows.map((row) => row.workTitle)).toEqual(["Piece", "Woven", "Piece", "Last"]);
  });

  it("ignores a song that comes back with no spoken stretch, and stretches in two runs", () => {
    expect(improvisedPieces([song(1, "A", { joinsNext: true }), song(2, "B", { joinsNext: true }), song(1, "A")])).toEqual([]);
    expect(improvisedPieces([song(1, "A", { delivery: "SPOKEN" }), song(2, "B"), song(1, "A", { delivery: "SPOKEN" })])).toEqual([]);
  });
});
