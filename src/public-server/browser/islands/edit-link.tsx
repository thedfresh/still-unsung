// The browser bundle of the "edit-link" island (HSA-607): the curator's Edit link.
import { EditLink } from "@/components/ui/edit-link";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("edit-link", EditLink);
