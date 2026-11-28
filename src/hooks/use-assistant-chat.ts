"use client";

import { useEffect, useRef, useState } from "react";
import { type ChatTurn, type Household, LIMITS } from "@/lib/air/profile";
import { askAssistant } from "@/lib/client/api";
import { errorMessage, isAbortError } from "@/lib/errors";

/**
 * Trims the conversation to what the server accepts: the most recent turns, each within limits.
 * @param turns - full conversation so far.
 */
export function recentHistory(turns: readonly ChatTurn[]): ChatTurn[] {
  return turns
    .slice(-LIMITS.chatHistoryMax)
    .map((turn) => ({ ...turn, content: turn.content.slice(0, LIMITS.chatReplyMax) }));
}

/**
 * Text for the polite live region: announces "thinking" and then only the newest reply.
 * @param turns - conversation so far.
 * @param busy - whether a reply is pending.
 */
export function liveAnnouncement(turns: readonly ChatTurn[], busy: boolean): string {
  if (busy) return "AirShift is thinking.";
  const last = turns.at(-1);
  return last?.role === "assistant" ? `AirShift replied: ${last.content}` : "";
}

export interface AssistantChat {
  turns: ChatTurn[];
  busy: boolean;
  error: string;
  /** Set when the last answer came from the engine because AI was unavailable. */
  notice: string;
  announcement: string;
  send: (message: string) => Promise<void>;
}

/**
 * Conversation state for the assistant, with cancellation on unmount.
 * @param household - the household the questions are about.
 */
export function useAssistantChat(household: Household): AssistantChat {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function send(message: string): Promise<void> {
    const text = message.trim();
    if (text === "" || busy) return;
    setError("");
    setBusy(true);
    const history = recentHistory(turns);
    setTurns((previous) => [...previous, { role: "user", content: text }]);
    const current = new AbortController();
    controller.current = current;
    try {
      const { reply, notice: aiNotice = "" } = await askAssistant(
        household,
        history,
        text,
        current.signal,
      );
      setNotice(aiNotice);
      setTurns((previous) => [...previous, { role: "assistant", content: reply }]);
    } catch (caught) {
      if (!isAbortError(caught)) {
        setError(errorMessage(caught, "AirShift could not answer. Try again."));
      }
    } finally {
      setBusy(false);
    }
  }

  return { turns, busy, error, notice, send, announcement: liveAnnouncement(turns, busy) };
}
