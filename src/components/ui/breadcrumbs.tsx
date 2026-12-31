import Link from "next/link";

/** A step of a breadcrumb: its name, and its page. A step with no page is plain text. */
export interface Crumb {
  name: string;
  path?: string | null;
}

/**
 * The breadcrumb (round 3): small grey steps with a › between them, ending at the page you are
 * on. Each step with a page is a link, at least 24 pixels high. The JSON-LD of the trail is the
 * page's own (`breadcrumbJsonLd`), so this draws only what the reader sees. On a tinted
 * background (the show page's band hero), `tinted` draws the steps in the body colour: the grey
 * would fall below the 4.5:1 contrast there. With no `current`, the trail ends at its last ›: the
 * title beside it names the page (the list header, HSA-681).
 */
export function Breadcrumbs({ steps, current, className = "", tinted = false }: { steps: readonly Crumb[]; current?: string; className?: string; tinted?: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className={`text-small ${tinted ? "text-body" : "text-muted"} ${className}`.trim()}>
      <ol className="flex flex-wrap items-center gap-x-1.5">
        {steps.map((step, i) => (
          <li key={`${step.name}-${i}`} className="inline-flex items-center gap-1.5">
            {step.path ? (
              <Link href={step.path} className="inline-flex min-h-6 items-center text-body underline underline-offset-3 hover:text-ink">
                {step.name}
              </Link>
            ) : (
              step.name
            )}
            <span aria-hidden="true">›</span>
          </li>
        ))}
        {current !== undefined && (
          <li aria-current="page" className="inline-flex min-h-6 items-center">
            {current}
          </li>
        )}
      </ol>
    </nav>
  );
}
