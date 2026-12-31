// The browser bundle of the "list-hero" island (HSA-670): the tinted header of the plain server's
// show list, which follows the pill row's filter. `npm run build:public` builds it.
import { ListHero } from "@/components/ui/list/list-hero";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("list-hero", ListHero);
