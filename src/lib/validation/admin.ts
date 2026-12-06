import { z } from "zod";
import { idSchema } from "@/lib/ids";
import { NEW_NAME_MAX, NEW_RECORD_KINDS } from "@/lib/records/new-record";
import { ROLES } from "@/lib/roles";

/** Add a user who may sign in. */
export const addUserSchema = z.object({
  email: z.email("Enter a valid email address.").max(254),
  role: z.enum(ROLES, "Choose a role."),
  name: z.string().trim().max(100).optional(),
});

export const removeUserSchema = z.object({ userId: z.string().min(1).max(64) });

/** Make an agent access token. */
export const createTokenSchema = z.object({
  userId: z.string().min(1).max(64),
  label: z.string().trim().min(1, "Enter a label.").max(100),
});

export const revokeTokenSchema = z.object({ tokenId: idSchema });

/** What a list page's "New …" form sends (HSA-401): the kind, the name or title, and the evidence. */
export const newRecordInputSchema = z.object({
  kind: z.enum(NEW_RECORD_KINDS),
  // The length rule is `readNewName`'s, so the form and the save give one message; this cap only stops a huge input.
  name: z.string().max(NEW_NAME_MAX * 2),
  evidence: z.unknown(),
});
