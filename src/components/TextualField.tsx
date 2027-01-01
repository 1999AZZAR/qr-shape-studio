import type { HelpId } from "../help/content";
import { FieldHead } from "./FieldHead";

/** Single-line or multi-line input with its error shown beside it. */
export function TextualField({
  id,
  label,
  value,
  error,
  help,
  rows,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error: string | null;
  help?: HelpId;
  rows?: number;
  onChange: (value: string) => void;
}) {
  const errorId = `${id}-error`;
  const shared = {
    id,
    value,
    spellCheck: false,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? errorId : undefined,
  };
  return (
    <div className="field-group">
      <FieldHead help={help}>
        <label htmlFor={id}>{label}</label>
      </FieldHead>
      {rows ? (
        <textarea {...shared} rows={rows} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...shared} onChange={(event) => onChange(event.target.value)} />
      )}
      {error ? (
        <p className="inline-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
