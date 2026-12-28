// The browser entry of the loading bar (HSA-619): every page of the plain public server loads it.
import { watchLinks } from "@/public-server/browser/loading-bar";

watchLinks(window);
