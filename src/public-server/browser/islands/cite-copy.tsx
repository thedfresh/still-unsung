// The browser bundle of the "cite-copy" island (HSA-653): the Copy button of the "Cite this page" block.
import { CiteCopyButton } from "@/components/ui/cite-copy-button";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("cite-copy", CiteCopyButton);
