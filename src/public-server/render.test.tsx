import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Suspense } from "react";
import { describe, expect, it } from "vitest";
import { sendPage } from "@/public-server/render";

async function Slow({ text }: { text: string }) {
  await new Promise((resolve) => setTimeout(resolve, 5));
  return <p>{text}</p>;
}

describe("sendPage", () => {
  it("keeps a large Suspense boundary inline, with no script to reveal it", async () => {
    const text = "Invented show list. ".repeat(1500); // about 30 KB, over React's 12,800-byte chunk size
    const server = createServer((_req, res) => {
      void sendPage(
        res,
        <main>
          <Suspense fallback={<p>Loading…</p>}>
            <Slow text={text} />
          </Suspense>
        </main>,
        {},
      );
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const html = await (await fetch(`http://127.0.0.1:${port}/`)).text();
      expect(html).toContain(text);
      expect(html).not.toContain('hidden id="S:');
      expect(html).not.toContain("$RC(");
      expect(html).not.toContain("<script");
    } finally {
      server.close();
    }
  });
});
