// Proof B: PublicText without an async component. `use` suspends; with no Suspense boundary the
// shell waits, so the HTML still comes out whole and in order.
import { use, type ReactNode } from "react";
import { MarkdownBody } from "@/components/ui/markdown-body";
import { renderText } from "@/lib/data/text";
import { requestStore } from "react";
export function PublicText({ source, trailing }: { source: string; trailing?: ReactNode }) {
  const store = requestStore.getStore()!;
  let memo = store.get(PublicText) as Map<string, Promise<string>> | undefined;
  if (!memo) store.set(PublicText, (memo = new Map()));
  if (!memo.has(source)) memo.set(source, renderText(source) as Promise<string>);
  return <MarkdownBody source={use(memo.get(source)!)} links trailing={trailing} />;
}
