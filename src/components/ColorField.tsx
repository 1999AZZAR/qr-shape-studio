import { useEffect, useState } from "react";
import type { HelpId } from "../help/content";
import { FieldHead } from "./FieldHead";

function normalizeHexColor(value: string): string | null {
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const raw = match[1];
  const hex = raw.length === 3 ? [...raw].map((char) => char + char).join("") : raw;
  return `#${hex.toLowerCase()}`;
}

export function ColorField({
  id,
  label,
  value,
  help,
  resetSignal,
  onChange,
  onInvalid,
}: {
  id: string;
  label: string;
  value: string;
  help?: HelpId;
  /** Changing this discards a rejected draft even when the colour itself did not change. */
  resetSignal?: number;
  onChange: (value: string) => void;
  /** Reports a rejected draft, so export can refuse to use the colour still applied behind it. */
  onInvalid?: (id: string, invalid: boolean) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  const errorId = `${id}-error`;
  const normalizedDraft = normalizeHexColor(draft);
  const pending = normalizedDraft !== value.toLowerCase();
  useEffect(() => {
    setDraft(value);
    setInvalid(false);
  }, [value, resetSignal]);

  useEffect(() => {
    onInvalid?.(id, invalid || pending);
    return () => onInvalid?.(id, false);
  }, [id, invalid, onInvalid, pending]);

  const commitDraft = () => {
    const normalized = normalizeHexColor(draft);
    setInvalid(!normalized);
    if (!normalized) {
      return;
    }
    if (normalized === value.toLowerCase()) {
      setDraft(value);
      return;
    }
    setDraft(normalized);
    onChange(normalized);
  };

  return (
    <div className="field-group color-field">
      <FieldHead help={help}>
        <label htmlFor={id}>{label}</label>
      </FieldHead>
      <div className={invalid ? "color-control invalid" : "color-control"}>
      <span className="color-swatch" style={{ backgroundColor: value }}>
        <input id={id} type="color" value={value} onChange={(event) => onChange(event.target.value)} />
      </span>
      <input
        aria-label={`${label} hex colour`}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        className="hex-input"
        type="text"
        maxLength={7}
        spellCheck={false}
        value={draft}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          setInvalid(false);
          // Short codes commit on blur: "#1a2" is also the start of "#1a2b3c".
          const normalized = /^#?[0-9a-fA-F]{6}$/.test(next.trim()) ? normalizeHexColor(next) : null;
          if (normalized) {
            onChange(normalized);
          }
        }}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitDraft();
          }
        }}
      />
      </div>
      {invalid ? (
        <p className="inline-error" id={errorId} role="alert">
          Use a colour like #1a2b3c. The last valid colour is still shown.
        </p>
      ) : null}
    </div>
  );
}
