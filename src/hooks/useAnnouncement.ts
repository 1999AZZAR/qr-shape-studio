import { useEffect, useState } from "react";

/** Debounces live-region text. Pass null for transient states that should not be spoken. */
export function useAnnouncement(message: string | null, delay = 1000): string {
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    if (message === null) {
      return;
    }
    const handler = setTimeout(() => setAnnounced(message), delay);
    return () => clearTimeout(handler);
  }, [message, delay]);
  return announced;
}
