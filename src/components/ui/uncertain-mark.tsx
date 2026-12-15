import { doubtMarkWords } from "@/lib/data/wording";

/**
 * A small boxed "?" after a doubtful fact (HSA-554), in place of words such as "(possible)" or
 * "(date not known exactly)". The words stay as its hover text and its screen-reader text. Nothing
 * renders when there is no doubt. The one mark for every public page.
 */
export function UncertainMark({ doubt }: { doubt: string | null | undefined }) {
  if (!doubt) return null;
  const words = doubtMarkWords(doubt);
  return (
    <span
      title={words}
      data-uncertain=""
      className="ml-1 inline-flex size-4 shrink-0 items-center justify-center rounded-sm border border-muted align-middle text-label font-bold leading-none text-body"
    >
      <span aria-hidden="true">?</span>
      <span className="sr-only">{words}</span>
    </span>
  );
}
