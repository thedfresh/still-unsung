import type { Locator } from "@playwright/test";

/**
 * Wait until React has hydrated the element. The server sends the page as HTML: typing into a
 * field before its hydration can lose the selection, so a test that fills a field waits first.
 * React marks a hydrated element with a `__reactProps$` key.
 */
export async function waitForHydration(field: Locator): Promise<void> {
  await field.waitFor();
  await field.evaluate(
    (node) =>
      new Promise<void>((resolve) => {
        const hydrated = () => Object.keys(node).some((key) => key.startsWith("__reactProps$"));
        const check = () => (hydrated() ? resolve() : setTimeout(check, 20));
        check();
      }),
  );
}
