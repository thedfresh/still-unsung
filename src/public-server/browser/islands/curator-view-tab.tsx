// The browser bundle of the "curator-view-tab" island (HSA-607): the curator's Sources tab.
import { CuratorViewTab } from "@/components/ui/show/curator-views";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("curator-view-tab", CuratorViewTab);
