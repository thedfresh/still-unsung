// The browser bundle of the "performance-table" island (HSA-609): the song page's performances
// table, which sorts in the page. `npm run build:public` builds it with the plain-browser router
// parts and link.
import { PerformanceTable } from "@/components/ui/song/performance-table";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("performance-table", PerformanceTable);
