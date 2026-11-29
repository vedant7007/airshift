import { type JSX, type SubmitEvent, useState } from "react";
import { LIMITS } from "@/lib/air/profile";

interface ChatComposerProps {
  busy: boolean;
  onAsk: (message: string) => void;
}

/** The question box. It clears after sending and cannot send while a reply is pending. */
export function ChatComposer({ busy, onAsk }: ChatComposerProps): JSX.Element {
  const [draft, setDraft] = useState("");

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy || draft.trim() === "") return;
    onAsk(draft);
    setDraft("");
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 flex gap-2">
      <label htmlFor="assistant-input" className="sr-only">
        Your question
      </label>
      <input
        id="assistant-input"
        className="card px-3 py-2 w-full"
        value={draft}
        maxLength={LIMITS.chatMessageMax}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Ask about this day's air"
        autoComplete="off"
      />
      <button type="submit" className="btn btn-primary" disabled={busy || draft.trim() === ""}>
        Send
      </button>
    </form>
  );
}
