// The browser bundle of the "filtered-period" island (HSA-606): the pill row of a year, month or
// day page. `npm run build:public` builds it with the plain-browser router parts.
import { FilteredPeriod } from "@/components/ui/show/filtered-period";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("filtered-period", FilteredPeriod);
