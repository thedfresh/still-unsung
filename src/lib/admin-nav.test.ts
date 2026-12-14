import { describe, expect, it } from "vitest";
import { ADMIN_FORWARDS, ADMIN_JOBS, ADMIN_NAV, adminJobOf } from "./admin-nav";

// HSA-434, HSA-502, HSA-526: every admin path belongs to one job of the top bar.

describe("the top bar's jobs (HSA-526)", () => {
  it("has tabs for Shows, Songs, People, Bands, Places and Sources, and Settings and Changes in its menu", () => {
    expect(ADMIN_JOBS.filter((job) => !job.inMenu).map((job) => job.label)).toEqual(["Shows", "Songs", "People", "Bands", "Places", "Sources"]);
    expect(ADMIN_JOBS.filter((job) => job.inMenu).map((job) => job.label)).toEqual(["Settings", "Changes"]);
  });

  it("has no Home and no Catalogue; their old addresses forward", () => {
    expect(ADMIN_JOBS.map((job) => job.href)).not.toContain("/admin");
    expect(ADMIN_JOBS.map((job) => job.href)).not.toContain("/admin/catalogue");
    expect(ADMIN_FORWARDS).toEqual([
      { source: "/admin", destination: "/admin/shows" },
      { source: "/admin/catalogue", destination: "/admin/works" },
    ]);
  });
});

describe("adminJobOf", () => {
  it.each([
    ["/admin/shows", "shows"],
    ["/admin/shows/12", "shows"],
    ["/admin/works", "works"],
    ["/admin/works/5", "works"],
    ["/admin/works/5/lyrics", "works"],
    ["/admin/people/3", "people"],
    ["/admin/bands", "bands"],
    ["/admin/places/2", "places"],
    ["/admin/sources", "sources"],
    ["/admin/lists/set-types", "settings"],
    ["/admin/changes", "changes"],
    ["/admin/changes/pending/3", "changes"],
    ["/admin/changes/9/undo", "changes"],
    ["/admin/settings", "settings"],
    ["/admin/users", "settings"],
    ["/admin/rules", "changes"],
    ["/admin/changes/drafts", "changes"],
    ["/admin/account", "settings"],
  ])("puts %s under %s", (path, job) => {
    expect(adminJobOf(path)).toBe(job);
  });

  it.each(["/admin/unknown", "/admin/unknown/5", "/elsewhere"])("puts %s under no job", (path) => {
    expect(adminJobOf(path)).toBeNull();
  });

  it("gives every listed page a job that the top bar has", () => {
    const ids = ADMIN_JOBS.map((job) => job.id);
    for (const item of ADMIN_NAV) expect(ids).toContain(item.job);
  });
});
