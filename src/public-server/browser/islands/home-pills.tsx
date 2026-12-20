// The browser bundle of the "home-pills" island (HSA-613): the pill row of the home page. A choice
// opens /shows with the filter, as a page load.
import { HomePills } from "@/components/ui/home/home-pills";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("home-pills", HomePills);
