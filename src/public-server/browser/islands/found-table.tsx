// The browser bundle of the "found-table" island (HSA-678): a group of records a search found, which sorts in the page.
import { FoundTable } from "@/components/ui/search/found-table";
import { hydrateIslands } from "@/public-server/browser/hydrate";

hydrateIslands("found-table", FoundTable);
