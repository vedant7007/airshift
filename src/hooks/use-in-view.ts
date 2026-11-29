"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

/**
 * True once the element has scrolled into view, so an animation plays when people can see
 * it. Without IntersectionObserver it reports true at once.
 * @param threshold - share of the element that must be visible.
 */
export function useInView<T extends Element>(threshold = 0.35): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref, seen || typeof IntersectionObserver !== "function"];
}
