// The browser bundle of the "found-shows" island (HSA-613): the shows a search found, with the
// pill row that narrows them in place.
import { FoundShows } from "@/components/ui/show/found-shows";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("found-shows", FoundShows);
