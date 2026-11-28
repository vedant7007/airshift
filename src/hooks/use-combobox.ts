"use client";

import { type KeyboardEvent, useState } from "react";

export interface Combobox {
  open: boolean;
  active: number;
  setOpen: (open: boolean) => void;
  setActive: (index: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * Keyboard behaviour of a WAI-ARIA combobox: arrow keys move through options (wrapping),
 * Enter chooses the active option, Escape closes the list.
 * @param options - current options.
 * @param choose - called with the chosen option.
 */
export function useCombobox<T>(options: readonly T[], choose: (option: T) => void): Combobox {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const count = options.length;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    const moves: Partial<Record<string, () => void>> = {
      ArrowDown: () => {
        setOpen(true);
        setActive((active + 1) % count);
      },
      ArrowUp: () => setActive(active <= 0 ? count - 1 : active - 1),
      Enter: () => {
        const option = open ? options[active] : undefined;
        if (option === undefined) return;
        choose(option);
        setOpen(false);
      },
      Escape: () => setOpen(false),
    };
    const move = moves[event.key];
    if (!move || (count === 0 && event.key !== "Escape")) return;
    if (event.key !== "Escape") event.preventDefault();
    move();
  }

  return { open, active, setOpen, setActive, onKeyDown };
}
