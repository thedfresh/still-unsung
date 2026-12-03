import { describe, expect, it } from "vitest";
import { LEAK_MARK, planArchive } from "./archive-plan";

describe("the realistic archive plan (HSA-289)", () => {
  const plan = planArchive();

  it("has the size of the real archive", () => {
    expect(plan.shows.length).toBeGreaterThanOrEqual(800);
    expect(plan.segments.length).toBeGreaterThanOrEqual(8000);
    expect(plan.works.length).toBeGreaterThanOrEqual(450);
    expect(plan.people.length).toBeGreaterThanOrEqual(250);
  });

  it("is the same on every run", () => {
    expect(planArchive()).toEqual(plan);
  });

  it("has private records at every level, and marks each one", () => {
    const marked = (text: string) => text.toLowerCase().includes(LEAK_MARK);
    expect(plan.shows.filter((s) => !s.isPublic).every((s) => marked(s.slug))).toBe(true);
    expect(plan.works.filter((w) => !w.isPublic).every((w) => marked(w.slug))).toBe(true);
    expect(plan.people.filter((p) => !p.isPublic).every((p) => marked(p.slug))).toBe(true);
    expect(plan.places.some((p) => !p.isPublic && p.kind === "city")).toBe(true);
    expect(plan.places.some((p) => !p.isPublic && p.kind === "hall")).toBe(true);
    expect(plan.bands.some((b) => !b.isPublic)).toBe(true);
    expect(plan.sets.some((s) => !s.isPublic)).toBe(true);
    expect(plan.segments.some((s) => !s.isPublic)).toBe(true);
    const privateParents = new Set(plan.segments.flatMap((s, i) => (s.isPublic ? [] : [i])));
    expect(plan.segments.some((s) => s.isPublic && s.parent !== null && privateParents.has(s.parent))).toBe(true);
    expect(plan.notes.some((n) => !n.isPublic)).toBe(true);
    // No public record carries the mark.
    const publicRecords = [...plan.shows, ...plan.works, ...plan.people, ...plan.bands, ...plan.places].filter((r) => r.isPublic);
    const named = (r: object) => JSON.stringify([(r as { slug: string }).slug, (r as { name?: string }).name, (r as { title?: string }).title]);
    expect(publicRecords.some((r) => marked(named(r)))).toBe(false);
  });

  it("has the hard cases", () => {
    const has = (f: (s: (typeof plan.segments)[number]) => boolean) => plan.segments.some(f);
    expect(has((s) => s.extent === "FRAGMENT")).toBe(true);
    expect(has((s) => s.extent === "ABORTED")).toBe(true);
    expect(has((s) => s.delivery === "SPOKEN" && s.work !== null)).toBe(true);
    expect(has((s) => s.delivery === "SPOKEN" && s.work === null)).toBe(true);
    expect(has((s) => s.joins)).toBe(true);
    expect(plan.sets.some((s) => s.kind === "soundcheck")).toBe(true);
    for (const status of ["CANCELED", "SPURIOUS", "UNKNOWN"]) expect(plan.shows.some((s) => s.status === status)).toBe(true);
    expect(plan.shows.some((s) => s.dateCertainty !== "CONFIRMED")).toBe(true);
    expect(plan.shows.some((s) => s.month === null)).toBe(true);
    expect(plan.shows.some((s) => s.month !== null && s.day === null)).toBe(true);
    const dates = plan.shows.map((s) => `${s.year}-${s.month}-${s.day}`);
    expect(new Set(dates).size).toBeLessThan(dates.length);
  });

  it("weaves a work with another, joined by runs-into", () => {
    const woven = plan.segments.some((s, i) => {
      const [b, c] = [plan.segments[i + 1], plan.segments[i + 2]];
      return s.joins && b?.joins && c && c.set === s.set && c.work === s.work && b.work !== s.work;
    });
    expect(woven).toBe(true);
  });
});
