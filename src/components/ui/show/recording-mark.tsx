import { HAS_RECORDING } from "@/lib/data/wording/shows";

/** The small headphones mark of a show with a public recording (HSA-585): a stroke drawing in the band's ink. The shows finder's rows use it too. */
export function RecordingMark({ className = "ml-2 inline-block align-baseline" }: { className?: string }) {
  return (
    <svg
      role="img"
      aria-label={HAS_RECORDING}
      data-has-recording=""
      viewBox="0 0 24 24"
      className={`${className} size-4 shrink-0 text-band-ink`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <title>{HAS_RECORDING}</title>
      <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
    </svg>
  );
}
