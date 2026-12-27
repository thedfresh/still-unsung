import { JobCard, jobPage } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { AdminLink } from "@/components/admin/ui/admin-link";
import { getLinkReport } from "@/lib/data/link-report";
import { utcMinute } from "@/lib/dates/utc-minute";
import { OUTCOME_ORDER, OUTCOME_WORDS, RUNS_TO_BREAK } from "@/lib/link-check/outcome";

export const metadata = { title: "Broken links" };

/**
 * The broken outside links of the public site (HSA-657): each link that failed in two runs of the
 * check in a row, grouped by what went wrong, with the records that hold it. The page changes no
 * link: the user opens the record and fixes the link there.
 */
export default jobPage(async function BrokenLinks() {
  const report = await getLinkReport();
  const intro = report.lastRunAt
    ? `The check asked ${report.checked} addresses; the last answer came ${utcMinute(report.lastRunAt)} UTC. ${report.skipped} were not asked, because the robots rules of their sites forbid it. A link shows here when it failed in ${RUNS_TO_BREAK} runs in a row. Nothing changes a link: open the record and fix it.`
    : "The check has not run yet. It runs once a month, and a link shows here when it failed in two runs in a row.";
  return (
    <SettingsShell href="/admin/links" intro={intro}>
      {OUTCOME_ORDER.map((outcome) => {
        const links = report.broken.filter((link) => link.outcome === outcome);
        return (
          <JobCard key={outcome} id={`links-${outcome.toLowerCase()}`} title={`${OUTCOME_WORDS[outcome]} (${links.length})`}>
            {links.length === 0 ? (
              <p>None.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {links.map((link) => (
                  <li key={link.url} className="flex min-w-0 flex-col gap-1">
                    <span className="break-all font-semibold text-ink">{link.url}</span>
                    {link.movedTo ? <span className="break-all">Now at {link.movedTo}</span> : null}
                    <span className="text-small text-ground-muted">
                      {link.httpStatus ? `Answer ${link.httpStatus}. ` : "No answer. "}
                      Failed {link.failedRuns} runs{link.firstFailedAt ? ` since ${utcMinute(link.firstFailedAt)} UTC` : ""}.
                    </span>
                    <span>
                      Held by:{" "}
                      {link.holders.map((holder, index) => (
                        <span key={`${holder.label}-${index}`}>
                          {index > 0 ? ", " : ""}
                          {holder.href ? (
                            <AdminLink href={holder.href} className="font-semibold text-ink underline underline-offset-2 hover:decoration-2">
                              {holder.label}
                            </AdminLink>
                          ) : (
                            holder.label
                          )}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </JobCard>
        );
      })}
    </SettingsShell>
  );
});
