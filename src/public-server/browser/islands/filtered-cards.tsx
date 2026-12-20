// The browser bundle of the "filtered-cards" island (HSA-608): the pill row of the plain server's
// shows page. `npm run build:public` builds it with the plain-browser router parts.
import { FilteredCards } from "@/components/ui/show/filtered-cards";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("filtered-cards", FilteredCards);
