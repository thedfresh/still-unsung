import Link from "next/link";

/** A step of a breadcrumb: its name, and its page. A step with no page is plain text. */
export interface Crumb {
  name: string;
  path?: string | null;
}

/**
 * The breadcrumb (round 3): small grey steps with a › between them, ending at the page you are
 * on. Each step with a page is a link, at least 24 pixels high. The JSON-LD of the trail is the
 * page's own (`breadcrumbJsonLd`), so this draws only what the reader sees.
 */
export function Breadcrumbs({ steps, current, className = "" }: { steps: readonly Crumb[]; current: string; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={`text-small text-muted ${className}`.trim()}>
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
        <li aria-current="page" className="inline-flex min-h-6 items-center">
          {current}
        </li>
      </ol>
    </nav>
  );
}
