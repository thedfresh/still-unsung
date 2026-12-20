// The browser bundle of the "curator-view-hint" island (HSA-607): the curator's hint beside the tabs.
import { CuratorViewHint } from "@/components/ui/show/curator-views";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("curator-view-hint", CuratorViewHint);
