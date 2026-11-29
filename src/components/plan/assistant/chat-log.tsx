import { type JSX, useEffect, useRef } from "react";
import type { ChatTurn } from "@/lib/air/profile";

const BUBBLE = "max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5";
const USER_BUBBLE = `${BUBBLE} ml-auto rounded-br-sm bg-ink text-white`;
const APP_BUBBLE = `${BUBBLE} rounded-bl-sm border border-line bg-card text-ink`;

interface ChatLogProps {
  turns: ChatTurn[];
  busy: boolean;
}

/** The conversation, newest message scrolled into view. Each turn says who is speaking. */
export function ChatLog({ turns, busy }: ChatLogProps): JSX.Element {
  const logRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    logRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  return (
    // The log scrolls once a conversation grows, so the region is focusable for keyboard users.
    <div
      role="region"
      aria-label="Conversation history"
      tabIndex={0}
      className="mt-4 max-h-96 overflow-y-auto"
    >
      <ol ref={logRef} aria-label="Conversation" aria-busy={busy} className="space-y-3">
        {turns.map((turn, index) => {
          const fromUser = turn.role === "user";
          return (
            // Turns are append-only and never reordered, so the position is a stable key.
            <li key={index} className={fromUser ? USER_BUBBLE : APP_BUBBLE}>
              <span className="sr-only">{fromUser ? "You said: " : "AirShift replied: "}</span>
              {turn.content}
            </li>
          );
        })}
        {busy && <li className={`${APP_BUBBLE} font-semibold`}>AirShift is thinking...</li>}
      </ol>
    </div>
  );
}
