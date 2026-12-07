import { z } from "zod";
import { DELETE_WITH_PARTS_TYPES } from "@/lib/data/compound/record-uses";
import { idSchema } from "@/lib/ids";

/** The record of an editor's delete (HSA-402) or merge (HSA-403): one of the five types, and its ID. */
export const editorRecordInput = z.object({ type: z.string().refine((type) => DELETE_WITH_PARTS_TYPES.includes(type)), id: idSchema });

/** The version the review read, which the save checks, and the evidence of the change. */
export const editorSaveInput = editorRecordInput.extend({ rev: z.number().int().min(1), evidence: z.unknown() });
