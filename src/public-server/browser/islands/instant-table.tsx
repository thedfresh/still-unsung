// The browser bundle of the "instant-table" island (HSA-609): an instant list (`/songs`), which
// filters, switches tabs and sorts in the page. `npm run build:public` builds it with the
// plain-browser router parts.
import { InstantTable } from "@/components/ui/list/instant-table";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("instant-table", InstantTable);
