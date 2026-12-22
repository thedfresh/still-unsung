import { NEWSLETTER_ACTION, SITE_NAME } from "@/lib/site-config";

/**
 * The newsletter sign-up (A6.4). The home page and the footer both use it, and both post to the
 * same Buttondown list. `idPrefix` makes the element ids unique on a page that shows it twice.
 * It is a plain form: it works without JavaScript.
 */
export function NewsletterForm({ idPrefix, prominent = false }: { idPrefix: string; prominent?: boolean }) {
  const inputId = `${idPrefix}-email`;
  const headingId = `${idPrefix}-heading`;
  return (
    <section
      aria-labelledby={headingId}
      className={prominent ? "flex flex-col gap-3 rounded-card border border-line bg-surface p-5" : "flex flex-col gap-2"}
    >
      <h2 id={headingId} className={prominent ? "text-section font-semibold text-ink" : "text-small font-semibold text-ink"}>
        {prominent ? `Get news from ${SITE_NAME}` : "Get archive updates by email"}
      </h2>
      {prominent ? <p className="text-body">New shows and findings in the archive, by email. No other mail.</p> : null}
      <form action={NEWSLETTER_ACTION} method="post" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="embed" value="1" />
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor={inputId} className="text-small font-medium text-ink">
            Email address
          </label>
          <input
            id={inputId}
            type="email"
            name="email"
            required
            autoComplete="email"
            className="min-h-11 w-full rounded-control border border-line bg-paper px-3 text-body"
          />
        </div>
        <button type="submit" className="min-h-11 rounded-control bg-gold-darker px-4 font-semibold text-paper hover:bg-ink">
          Subscribe
        </button>
      </form>
    </section>
  );
}
