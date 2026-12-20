import { NOT_CERTAIN_WORDS, doubtMarkWords } from "@/lib/data/wording";

/**
 * A small boxed "?" after a doubtful fact (HSA-554), in place of words such as "(possible)" or
 * "(date not known exactly)". The words stay as its hover text and its screen-reader text. Nothing
 * renders when there is no doubt. The one mark for every public page. `quiet` shows the words
 * "(not certain)" in small sans instead of the box: the show page's header uses it (HSA-567).
 */
export function UncertainMark({ doubt, quiet = false }: { doubt: string | null | undefined; quiet?: boolean }) {
  if (!doubt) return null;
  const words = doubtMarkWords(doubt);
  if (quiet) {
    return (
      <span title={words} data-uncertain="" className="ml-2 align-middle font-sans text-small font-normal tracking-normal text-body">
        <span aria-hidden="true">{NOT_CERTAIN_WORDS}</span>
        <span className="sr-only">{`(${words})`}</span>
      </span>
    );
  }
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
