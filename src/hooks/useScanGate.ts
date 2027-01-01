import { useEffect, useState } from "react";
import { isReadable } from "../core/scan/check";

export type ScanStatus = "idle" | "checking" | "pass" | "fail";

export function useScanGate(
  svg: string,
  modules: number,
  text: string,
  enabled: boolean,
): ScanStatus {
  const [status, setStatus] = useState<ScanStatus>("idle");

  useEffect(() => {
    if (!enabled || !svg || modules <= 0 || !text.trim()) {
      setStatus("idle");
      return;
    }
    let cancelled = false;
    setStatus("checking");
    isReadable(svg, modules, text, () => cancelled)
      .then((ok) => {
        if (!cancelled) {
          setStatus(ok ? "pass" : "fail");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("fail");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [svg, modules, text, enabled]);

  return status;
}
