import type { JSX } from "react";

/** Three breath lines: the brand mark. Decorative; the link around it carries the name. */
export function Logo(): JSX.Element {
  return (
    <svg aria-hidden="true" width="34" height="34" viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="16" r="15" fill="#161514" />
      <path
        d="M7 12.5c3-2.4 6-2.4 9 0s6 2.4 9 0"
        stroke="#edeae3"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M7 17c3-2.4 6-2.4 9 0s6 2.4 9 0"
        stroke="#3f9b88"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M7 21.5c3-2.4 6-2.4 9 0s6 2.4 9 0"
        stroke="#edeae3"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}
