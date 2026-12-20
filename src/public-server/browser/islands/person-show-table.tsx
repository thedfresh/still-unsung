// The browser bundle of the "person-show-table" island (HSA-611): the person page's shows table,
// which sorts in the page. `npm run build:public` builds it with the plain-browser router parts
// and link.
import { PersonShowTable } from "@/components/ui/person/person-show-table";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("person-show-table", PersonShowTable);
