// The entry of the plain public server's bundle (`npm run build:public`, then
// `npm run start:public`). It reads its settings, loads the static files the build wrote beside
// it, and listens. Settings: `src/public-server/settings.ts`.
import path from "node:path";
import { checkHealth } from "@/lib/data/health";
import { mainNavItems } from "@/lib/data/menu";
import { loadAssets } from "@/public-server/assets";
import { PAGES } from "@/public-server/pages";
import { createPublicServer } from "@/public-server/server";
import { setImageCopies } from "@/public-server/stubs/next-image";
import { readSettings, type PublicServerSettings } from "@/public-server/settings";

/** The settings; a bad one stops the server with its message, and no stack. */
function settingsOrExit(): PublicServerSettings {
  try {
    return readSettings(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const settings = settingsOrExit();

// The bundle is `build/public-server/server.mjs`; `public/` is at the repository's root.
const buildDir = import.meta.dirname;
const assets = await loadAssets(buildDir, path.resolve(buildDir, "../../public"));
setImageCopies(assets.images);
const server = createPublicServer({ next: settings.next, assets, pages: PAGES, navItems: mainNavItems, health: checkHealth, storePages: settings.storePages });

server.listen(settings.port, settings.host, () => {
  console.log(`[public-server] Listening on http://${settings.host}:${settings.port}; every other request goes to ${settings.next.origin}; stored show list ${settings.storePages ? "on" : "off"}.`);
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
