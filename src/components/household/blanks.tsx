import type { JSX, ReactNode } from "react";

interface FieldBase {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

const describedBy = (id: string, hint?: string, error?: string): string | undefined =>
  [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;

function FieldFrame({
  id,
  label,
  hint,
  error,
  children,
}: FieldBase & { children: ReactNode }): JSX.Element {
  return (
    <div>
      <label htmlFor={id} className="label mb-1.5">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="hint mt-1">
          {hint}
        </p>
      )}
      <FieldError id={id} error={error} />
    </div>
  );
}

interface SelectFieldProps<T extends string> extends FieldBase {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}

/** A labelled dropdown. */
export function SelectField<T extends string>({
  value,
  options,
  onChange,
  ...frame
}: SelectFieldProps<T>): JSX.Element {
  return (
    <FieldFrame {...frame}>
      <select
        id={frame.id}
        className="field"
        value={value}
        aria-describedby={describedBy(frame.id, frame.hint, frame.error)}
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
    </FieldFrame>
  );
}

interface InputFieldProps extends FieldBase {
  value: string;
  type: "time" | "number";
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: string) => void;
}

/** A labelled time or number field. */
export function InputField({
  value,
  type,
  onChange,
  min,
  max,
  step,
  ...frame
}: InputFieldProps): JSX.Element {
  return (
    <FieldFrame {...frame}>
      <input
        id={frame.id}
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        className="field"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-invalid={Boolean(frame.error)}
        aria-describedby={describedBy(frame.id, frame.hint, frame.error)}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldFrame>
  );
}

interface CheckOptionProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

/** A checkbox shown as a large tappable tile. */
export function CheckOption({ id, checked, onChange, children }: CheckOptionProps): JSX.Element {
  return (
    <label htmlFor={id} className="option">
      <input
        id={id}
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span aria-hidden="true" className="tick">
        {checked ? "✓" : ""}
      </span>
      {children}
    </label>
  );
}

interface RadioOptionsProps<T extends string> {
  name: string;
  legend: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}

/** A group of radio tiles with a visible legend. */
export function RadioOptions<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
}: RadioOptionsProps<T>): JSX.Element {
  return (
    <fieldset>
      <legend className="label mb-1.5">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map(([option, text]) => (
          <label key={option} htmlFor={`${name}-${option}`} className="option">
            <input
              id={`${name}-${option}`}
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option}
              onChange={() => onChange(option)}
            />
            <span aria-hidden="true" className="tick rounded-full">
              {value === option ? "●" : ""}
            </span>
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Inline error under a field, referenced by the field's aria-describedby. */
export function FieldError({ id, error }: { id: string; error?: string }): JSX.Element | null {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="mt-1 text-sm font-medium text-alert">
      {error}
    </p>
  );
}
