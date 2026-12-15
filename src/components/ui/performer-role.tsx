import { UncertainMark } from "@/components/ui/uncertain-mark";
import { publicCertaintyWords } from "@/lib/data/wording";

/**
 * A person's part in a show, "guest" or "Member", with a "?" mark when the part is doubtful
 * (HSA-554). It takes the place of the words "guest, possible" (`performerRole`) on the page.
 */
export function PerformerRole({ role, certainty, capital = false }: { role: "member" | "guest" | "absent"; certainty: string; capital?: boolean }) {
  return (
    <>
      {capital ? `${role.charAt(0).toUpperCase()}${role.slice(1)}` : role}
      <UncertainMark doubt={publicCertaintyWords(certainty)} />
    </>
  );
}
