import { MODEL, modelInfo } from "@/lib/content-access";

/** The fields that point at a record of this type, by model: what can stay attached to it. */
export function referrersOf(type: string): Map<string, string[]> {
  const kind = modelInfo(type).entityKind;
  const out = new Map<string, string[]>();
  for (const [model, info] of Object.entries(MODEL.models)) {
    // Backlinks and addresses are derived: the database removes them with the record.
    if (model === "Backlink" || model === "Address") continue;
    for (const [field, value] of Object.entries(info.fields)) {
      if (field === "id" || !value.fk) continue;
      if (value.fk === type || (kind !== null && value.fk === "Entity")) out.set(model, [...(out.get(model) ?? []), field]);
    }
  }
  return out;
}
