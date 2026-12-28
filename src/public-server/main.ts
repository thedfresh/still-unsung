// The entry of the plain public server's bundle (`npm run build:public`, then
// `npm run start:public`). It reads its settings, loads the static files the build wrote beside
// it, and listens. Settings: `src/public-server/settings.ts`.
import path from "node:path";
import { checkHealth } from "@/lib/data/health";
import { mainNavItems } from "@/lib/data/menu";
import { log } from "@/lib/reporting/log";
import { reportError, startServerReporting } from "@/lib/reporting/server";
import { registerReporter } from "@/lib/reporting/unexpected";
import { loadAssets } from "@/public-server/assets";
import { exitOnUnhandledRejection } from "@/public-server/rejections";
import { PAGES } from "@/public-server/pages";
import { createPublicServer } from "@/public-server/server";
import { setImageCopies } from "@/public-server/stubs/next-image";
import { readSettings, type PublicServerSettings } from "@/public-server/settings";

/** The settings; a bad one stops the server with its message, and no stack. */
function settingsOrExit(): PublicServerSettings {
  try {
    return readSettings(process.env);
  } catch (error) {
    log("error", "The settings are not valid", { reason: error instanceof Error ? error.message : String(error) });
    process.exit(1);
  }
}

const settings = settingsOrExit();
// Error reporting is on only when SENTRY_DSN is set (HSA-27).
const reporting = startServerReporting(process.env, undefined, "none");
registerReporter(reportError);
// An unhandled rejection exits the process, as in Node, after its report is sent.
exitOnUnhandledRejection();

// The bundle is `build/public-server/server.mjs`; `public/` is at the repository's root.
const buildDir = import.meta.dirname;
const assets = await loadAssets(buildDir, path.resolve(buildDir, "../../public"));
setImageCopies(assets.images);
const server = createPublicServer({ next: settings.next, assets, pages: PAGES, navItems: mainNavItems, health: checkHealth, storePages: settings.storePages });

server.listen(settings.port, settings.host, () => {
  log("info", "[public-server] Listening", { host: settings.host, port: settings.port, next: settings.next.origin, storePages: settings.storePages, reporting });
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
