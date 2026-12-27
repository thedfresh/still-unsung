import { runLinkCheck } from "../src/lib/data/link-check/run.ts";
import { withDatabase } from "./with-database.ts";

// Usage: npm run links:check
// The link-rot check (HSA-657). It asks for every outside link the public site shows, one request
// at a time to each site, with a wait between requests. It changes no link: it writes `LinkCheck`
// rows only, and the admin page "Broken links" lists the ones that failed in two runs. It writes
// to the database named by DATABASE_URL: check that value before you run it. The output names
// counts only, never an address: a log may be public.
await withDatabase(async (db) => {
  const counts = await runLinkCheck(db);
  console.log(
    `Asked ${counts.asked} addresses: ${counts.failed} failed, ${counts.skipped} skipped by robots rules, ${counts.deferred} left for the next run (a site had trouble). Dropped ${counts.dropped} that no page shows.`,
  );
});
