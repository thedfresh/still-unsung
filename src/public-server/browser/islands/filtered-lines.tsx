// The browser bundle of the "filtered-lines" island (HSA-675): the pill row of a band page's
// "Full setlists" tab. `npm run build:public` builds it with the plain-browser router parts.
import { FilteredLines } from "@/components/ui/list/filtered-lines";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("filtered-lines", FilteredLines);
