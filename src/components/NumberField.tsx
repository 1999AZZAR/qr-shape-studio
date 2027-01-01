import type { HelpId } from "../help/content";
import { FieldHead } from "./FieldHead";

export function NumberField({
  id,
  label,
  value,
  min,
  max,
  step,
  error,
  help,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  min: number;
  max: number;
  step?: number;
  error: string | null;
  help?: HelpId;
  onChange: (value: string) => void;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="field-group">
      <FieldHead help={help}>
        <label htmlFor={id}>{label}</label>
      </FieldHead>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <p className="inline-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
