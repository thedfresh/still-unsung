import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RuleCheck } from "@/components/admin/changes/rule-check";

// HSA-438, HSA-472: the rule check runs only when asked. A new visit shows the button and no result;
// the run itself (the whole-database check) is tested in tests/db/save-rules.test.ts.

afterEach(cleanup);

describe("the rule check", () => {
  it("shows the button and no result before the admin asks", () => {
    render(<RuleCheck />);
    expect(screen.getByRole("button", { name: "Check the rules now" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Result of the check" })).toBeNull();
    expect(screen.queryByText(/Checked at/)).toBeNull();
    expect(screen.getByText("The check reads the whole database and can take a while. It runs only when you ask.")).toBeTruthy();
  });
});
