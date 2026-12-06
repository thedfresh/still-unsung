import { Message } from "@/components/admin/ui/components";

/**
 * Why an open preview cannot be applied now: a record changed, or a list value is missing. An
 * agent's preview page and the show editor's proposal drawer (HSA-232) both show it.
 */
export function PreviewWarnings({ warnings, noun }: { warnings: string[]; noun: "preview" | "proposal" }) {
  if (warnings.length === 0) return null;
  return (
    <Message tone="error">
      <p>This {noun} cannot be applied now:</p>
      <ul className="list-disc pl-6">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </Message>
  );
}
