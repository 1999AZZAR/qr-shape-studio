import { useState } from "react";

/** Keeps the typed draft and its error apart from the last valid number, so the preview survives typos. */
export function useNumberInput(initial: number, min: number, max: number, message: string) {
  const [value, setValue] = useState(initial);
  const [input, setInput] = useState(String(initial));
  const [error, setError] = useState<string | null>(null);

  const update = (raw: string) => {
    setInput(raw);
    const trimmed = raw.trim();
    const parsed = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || parsed < min || parsed > max) {
      setError(message);
      return;
    }
    setError(null);
    setValue(parsed);
  };

  const reset = () => {
    setValue(initial);
    setInput(String(initial));
    setError(null);
  };

  return { value, input, error, update, reset };
}
