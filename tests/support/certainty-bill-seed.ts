import { randomBytes } from "node:crypto";
import { query } from "./auth-fixtures";
import { addShow, entity, freeDate, row } from "./show-builder";

/** One show with a probable and a possible bill entry. Invented data only. */
export async function seedBill() {
  const tag = randomBytes(4).toString("hex");
  const { year, month, day } = await freeDate();
  const showId = await addShow({ slug: `certainty-${tag}`, year, month, day });
  const acts = { probable: `Alpha Act ${tag}`, possible: `Beta Act ${tag}` };
  let position = 1;
  for (const [certainty, name] of [["PROBABLE", acts.probable], ["POSSIBLE", acts.possible]]) {
    const personId = await entity("PERSON");
    await row("people", ["id", "name", "key"], [personId, name, `certainty-${personId}-${tag}`]);
    const billId = await entity("BILL_ENTRY");
    await row("bill_entries", ["id", "showId", "actPersonId", "role", "position"], [billId, showId, personId, "CO_BILL", position++]);
    await query(`UPDATE bill_entries SET certainty = $2::"Certainty" WHERE id = $1`, [billId, certainty]);
  }
  return { showId, slug: `certainty-${tag}`, acts };
}
