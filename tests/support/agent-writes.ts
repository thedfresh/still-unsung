import { applyChanges as applyAs } from "@/lib/data/changes/apply";
import { previewChanges as previewAs, type PreviewInput } from "@/lib/data/changes/preview";
import { previewUndo as previewUndoAs } from "@/lib/data/changes/undo";
import { agentActor } from "./actors";

/**
 * The write functions for a seeded agent user, given only the user's ID. Most database tests act
 * as an agent; a test of another role or of the role rules calls the real functions with an actor.
 */
export const previewChanges = (agentId: string, input: PreviewInput) => previewAs(agentActor(agentId), input);
export const applyChanges = (agentId: string, token: string, isPublic?: boolean) => applyAs(agentActor(agentId), token, isPublic);
export const previewUndo = (agentId: string, changesetId: number) => previewUndoAs(agentActor(agentId), changesetId);
