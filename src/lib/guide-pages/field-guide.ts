import { addressOf } from "@/lib/data/addresses/paths";

/** The Field Guide's guide page (HSA-667): the home page and the Explore page feature it, and the old `/hunter` forwards to it. */
export const FIELD_GUIDE_SLUG = "field-guide";

/** The Field Guide's address: `/guides/field-guide`. */
export const FIELD_GUIDE_PATH = addressOf("GuidePage", FIELD_GUIDE_SLUG) as string;
