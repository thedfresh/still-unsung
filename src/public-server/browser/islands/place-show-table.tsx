// The browser bundle of the "place-show-table" island (HSA-610): the place page's shows table,
// which sorts in the page. `npm run build:public` builds it with the plain-browser router parts
// and link.
import { PlaceShowTable } from "@/components/ui/place/place-show-table";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("place-show-table", PlaceShowTable);
