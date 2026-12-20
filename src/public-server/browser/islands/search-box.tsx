// The browser bundle of the "search-box" island (HSA-607): the header search box.
import { SearchBox } from "@/components/ui/search-box";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("search-box", SearchBox);
