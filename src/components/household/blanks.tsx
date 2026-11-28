import type { JSX, ReactNode } from "react";

interface BlankBase {
  id: string;
  /** Spoken label; the sentence around the blank gives sighted users the same meaning. */
  label: string;
  error?: string;
}

const errorProps = (id: string, error?: string) => ({
  "aria-invalid": Boolean(error),
  "aria-describedby": error ? `${id}-error` : undefined,
});

interface SelectBlankProps<T extends string> extends BlankBase {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}

/** A dropdown that reads as part of a sentence. */
export function SelectBlank<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: SelectBlankProps<T>): JSX.Element {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        className="blank"
        value={value}
        onChange={(event) => {
          const next = options.find(([option]) => option === event.target.value);
          if (next) onChange(next[0]);
        }}
      >
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </>
  );
}

interface InputBlankProps extends BlankBase {
  value: string;
  type: "time" | "number";
  width: string;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: string) => void;
}

/** A time or number field that reads as part of a sentence. */
export function InputBlank({
  id,
  label,
  value,
  type,
  width,
  error,
  onChange,
  ...range
}: InputBlankProps): JSX.Element {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        className={`blank text-center ${width}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        {...range}
        {...errorProps(id, error)}
      />
    </>
  );
}

interface ChipProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

/** A checkbox styled as a pill. */
export function Chip({ id, checked, onChange, children }: ChipProps): JSX.Element {
  return (
    <label htmlFor={id} className="chip cursor-pointer">
      <input
        id={id}
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span aria-hidden="true">{checked ? "✓" : "+"}</span>
      {children}
    </label>
  );
}

/** Inline error under a sentence, referenced by its blank's aria-describedby. */
export function BlankError({ id, error }: { id: string; error?: string }): JSX.Element | null {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="mt-1 text-sm font-medium text-ember">
      {error}
    </p>
  );
}
