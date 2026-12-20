// The browser bundle of the "person-list-form" island (HSA-611): the people list's form, which
// applies each change as you make it. With no client router, each change is a full page load
// (the plain-browser `useReloadAt`). `npm run build:public` builds it with the plain-browser
// router parts and link.
import { PersonListForm } from "@/components/ui/person/person-list-form";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("person-list-form", PersonListForm);
