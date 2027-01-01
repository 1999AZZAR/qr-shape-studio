import { useEffect, useState } from "react";
import { isReadable } from "../core/scan/check";

export type ScanStatus = "idle" | "checking" | "pass" | "fail";

export function useScanGate(
  svg: string,
  modules: number,
  text: string,
  enabled: boolean,
): ScanStatus {
  const [result, setResult] = useState<{ svg: string; text: string; ok: boolean } | null>(null);
  const active = enabled && Boolean(svg) && modules > 0 && Boolean(text.trim());

  useEffect(() => {
    if (!active) {
      setResult(null);
      return;
    }
    let cancelled = false;
    isReadable(svg, modules, text, () => cancelled)
      .catch(() => false)
      .then((ok) => {
        if (!cancelled) {
          setResult({ svg, text, ok });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [svg, modules, text, active]);

  if (!active) {
    return "idle";
  }
  // A verdict only counts for the exact artwork it was computed from.
  if (result?.svg !== svg || result.text !== text) {
    return "checking";
  }
  return result.ok ? "pass" : "fail";
}
