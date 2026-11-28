"use client";

import type { JSX } from "react";
import { useAssistantChat } from "@/hooks/use-assistant-chat";
import type { Household } from "@/lib/air/profile";
import { ChatComposer } from "./assistant/chat-composer";
import { ChatLog } from "./assistant/chat-log";

const SUGGESTIONS = [
  "Is it safe for my kids to play outside this evening?",
  "When should I open the windows?",
  "Which mask actually works for this smog?",
];

interface AssistantChatProps {
  household: Household;
}

/** Questions about the planned day's air and plan. New replies are announced through a polite live region. */
export function AssistantChat({ household }: AssistantChatProps): JSX.Element {
  const { turns, busy, error, notice, send, announcement } = useAssistantChat(household);
  const ask = (message: string): void => {
    void send(message);
  };

  return (
    <section aria-labelledby="assistant-heading" className="slip p-6">
      <h2 id="assistant-heading" className="display text-3xl">
        Ask AirShift
      </h2>
      <p className="text-muted">
        Ask about timing, children, masks, purifiers or a cleaner commute. Answers use your
        plan&rsquo;s numbers.
      </p>

      <ChatLog turns={turns} busy={busy} />

      {turns.length === 0 && (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Suggested questions">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => ask(suggestion)}
              className="chip text-left text-sm hover:bg-card"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      {notice !== "" && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-ember bg-ember-soft p-3 text-sm font-medium"
        >
          {notice}
        </p>
      )}

      {error !== "" && (
        <p role="alert" className="mt-3 font-medium text-ember">
          {error}
        </p>
      )}

      <ChatComposer busy={busy} onAsk={ask} />
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
