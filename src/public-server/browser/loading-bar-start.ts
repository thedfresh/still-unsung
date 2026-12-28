// The one script every page of the plain public server loads: the loading bar (HSA-619), and the
// reader's place on Back and Forward.
import { keepPlace } from "@/public-server/browser/keep-place";
import { watchLinks } from "@/public-server/browser/loading-bar";

watchLinks(window);
keepPlace(window);
