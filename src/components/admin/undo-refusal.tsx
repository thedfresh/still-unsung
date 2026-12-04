import { Message } from "@/components/admin/ui/components";

/** Why the one undo function refuses a change now, in plain words: the confirm page and the record panel show it. */
export function UndoRefusal({ title, messages }: { title: string; messages: string[] }) {
  return (
    <Message tone="error">
      <p>{title}</p>
      <ul className="list-disc pl-6">
        {messages.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </Message>
  );
}
