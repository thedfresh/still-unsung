import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { registerReporter } from "@/lib/reporting/unexpected";
import { AppError, toErrorBody } from "./errors";

const reported: unknown[] = [];
registerReporter((error) => void reported.push(error));

afterEach(() => {
  reported.length = 0;
  vi.restoreAllMocks();
});

describe("toErrorBody", () => {
  it("hides the details of an unknown error and logs it", () => {
    const log = vi.fn();
    const secret = new Error('relation "internal_table" does not exist');
    const { body, status } = toErrorBody(secret, log);
    expect(status).toBe(500);
    expect(body).toEqual({ error: { code: "internal", message: "Something went wrong." } });
    expect(JSON.stringify(body)).not.toContain("internal_table");
    expect(log).toHaveBeenCalledWith("Unexpected error", secret);
  });

  it("writes one structured line and reports an unknown error, never the error object", async () => {
    const out = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const error = Object.assign(new Error("Save failed\nPRIVATE-NOTE-TEXT"), { record: { note: "PRIVATE-NOTE-TEXT" } });
    toErrorBody(error);
    await vi.waitFor(() => expect(reported).toEqual([error]));
    expect(out).toHaveBeenCalledTimes(1);
    const [line] = out.mock.calls[0];
    expect(typeof line).toBe("string");
    expect(JSON.parse(line as string)).toMatchObject({ level: "error", message: "Unexpected error", error: { name: "Error", message: "Save failed" } });
    expect(line).not.toContain("PRIVATE-NOTE-TEXT");
  });

  it("does not log or report an expected error", async () => {
    const out = vi.spyOn(console, "error").mockImplementation(() => undefined);
    toErrorBody(new AppError("not_found"));
    toErrorBody(new z.ZodError([]));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(out).not.toHaveBeenCalled();
    expect(reported).toEqual([]);
  });
});
