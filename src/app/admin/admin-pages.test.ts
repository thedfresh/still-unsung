import { isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Every Prisma read goes through `getPrisma`. This spy fails the test when a page reaches it.
const getPrisma = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ getPrisma, createPrismaClient: getPrisma }));
// Nobody is signed in: `getCurrentUser` returns null, as it does for a request with no session.
vi.mock("@/lib/current-user", () => ({ getCurrentUser: vi.fn(async () => null) }));
vi.mock("@/auth", () => ({ auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn(), handlers: {} }));

/** Every admin page, found from the files: a new page is covered with no change here. */
const PAGE_MODULES = import.meta.glob<{ default: (props: unknown) => ReactNode }>("./**/page.tsx");

/** Pages that are public on purpose: the visitor must reach them to sign in. */
const PUBLIC_PAGES = new Set(["sign-in/page.tsx"]);

/** Dummy values for the dynamic segments of a route, such as `[id]`. A read of them would still fail. */
function paramsOf(file: string): Promise<Record<string, string>> {
  const names = [...file.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
  return Promise.resolve(Object.fromEntries(names.map((name) => [name, name === "id" ? "1" : "works"])));
}

/**
 * Render a server page the way Next.js would, far enough to meet its first redirect: call each
 * function component (async ones too) and walk into the children. Stop at the first throw.
 */
async function renderUntilDone(node: ReactNode): Promise<void> {
  if (Array.isArray(node)) {
    for (const child of node) await renderUntilDone(child);
    return;
  }
  if (!isValidElement(node)) return;
  const { type, props } = node as { type: unknown; props: { children?: ReactNode } };
  if (typeof type === "function") {
    await renderUntilDone(await (type as (p: unknown) => ReactNode | Promise<ReactNode>)(props));
  } else {
    await renderUntilDone(props.children);
  }
}

function redirectTarget(err: unknown): string | null {
  const digest = (err as { digest?: unknown } | null)?.digest;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT")) return null;
  return digest.split(";")[2] ?? null;
}

const pages = Object.keys(PAGE_MODULES)
  .map((key) => key.slice(2))
  .filter((file) => !PUBLIC_PAGES.has(file));

describe("admin pages, signed out", () => {
  beforeEach(() => {
    getPrisma.mockReset();
    getPrisma.mockImplementation(() => {
      throw new Error("The data layer ran for a signed-out request.");
    });
  });

  it("finds the admin pages from the files", () => {
    expect(pages).toContain("page.tsx");
    expect(pages).toContain("shows/[id]/edit/page.tsx");
    expect(pages.length).toBeGreaterThanOrEqual(10);
  });

  it.each(pages)("%s sends the visitor to sign in and reads no data", async (file) => {
    const mod = await PAGE_MODULES[`./${file}`]();
    const props = { params: paramsOf(file), searchParams: Promise.resolve({}) };
    const error = await renderUntilDone(mod.default(props)).then(
      () => null,
      (err: unknown) => err,
    );
    expect(error, "the page must redirect").not.toBeNull();
    expect(redirectTarget(error)).toBe("/admin/sign-in");
    expect(getPrisma).not.toHaveBeenCalled();
  });
});
