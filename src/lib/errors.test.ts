import { describe, expect, it, vi } from "vitest";
import { toErrorBody } from "./errors";

describe("toErrorBody", () => {

  it("hides the details of an unknown error and logs it", () => {
    const log = vi.fn();
    const secret = new Error('relation "internal_table" does not exist');
    const { body, status } = toErrorBody(secret, log);
    expect(status).toBe(500);
    expect(body).toEqual({ error: { code: "internal", message: "Something went wrong." } });
    expect(JSON.stringify(body)).not.toContain("internal_table");
    expect(log).toHaveBeenCalledWith("Unexpected error:", secret);
  });
});
