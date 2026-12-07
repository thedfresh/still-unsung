import { describe, expect, it } from "vitest";
import { ADMIN_JOBS, ADMIN_NAV, adminJobOf } from "./admin-nav";

// HSA-434: every admin path belongs to one job of the rail.

describe("adminJobOf", () => {
  it.each([
    ["/admin", "home"],
    ["/admin/shows", "shows"],
    ["/admin/shows/12", "shows"],
    ["/admin/catalogue", "catalogue"],
    ["/admin/works", "catalogue"],
    ["/admin/works/5", "catalogue"],
    ["/admin/works/5/lyrics", "catalogue"],
    ["/admin/sources", "catalogue"],
    ["/admin/lists/set-types", "catalogue"],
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

  it("gives every listed page a job that the rail has", () => {
    const ids = ADMIN_JOBS.map((job) => job.id);
    for (const item of ADMIN_NAV) expect(ids).toContain(item.job);
  });
});
