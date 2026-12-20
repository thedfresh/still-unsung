// The browser bundle of the "sources-view-link" island (HSA-607): the curator's link to the Sources view.
import { SourcesViewLink } from "@/components/ui/show/sources-view-link";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("sources-view-link", SourcesViewLink);
