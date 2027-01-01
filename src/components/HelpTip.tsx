import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { HELP, type HelpId } from "../help/content";
import { EDGE, isSheetViewport, placePopover } from "../help/position";

const supportsPopover = typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;

export function HelpTip({ topic }: { topic: HelpId }) {
  const { name, body } = HELP[topic];
  const panelId = `help-${topic}-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const close = useCallback(() => {
    const panel = panelRef.current;
    if (supportsPopover && panel?.matches(":popover-open")) {
      panel.hidePopover();
    }
    if (!supportsPopover) {
      setOpen(false);
    }
  }, []);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) {
      return;
    }
    const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
    panel.toggleAttribute("data-sheet", isSheetViewport(viewport.width));
    panel.style.maxHeight = "";
    const { top, left, maxHeight } = placePopover(
      trigger.getBoundingClientRect(),
      { width: panel.offsetWidth, height: panel.offsetHeight },
      viewport,
    );
    panel.style.top = `${Math.max(EDGE, top)}px`;
    panel.style.left = `${left}px`;
    panel.style.maxHeight = maxHeight === undefined ? "" : `${maxHeight}px`;
    panel.setAttribute("data-placed", "");
  }, []);

  useLayoutEffect(() => {
    if (open) {
      place();
    } else {
      panelRef.current?.removeAttribute("data-placed");
    }
  }, [open, place]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const isOwn = (target: EventTarget | null) =>
      target instanceof Node && Boolean(triggerRef.current?.contains(target) || panelRef.current?.contains(target));
    const handleFocus = (event: FocusEvent) => {
      if (!isOwn(event.target)) {
        close();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      if (document.activeElement === document.body || isOwn(document.activeElement)) {
        triggerRef.current?.focus();
      }
      close();
    };
    document.addEventListener("focusin", handleFocus);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("focusin", handleFocus);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, close, place]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="help-trigger"
        aria-label={`Help: ${name}`}
        aria-controls={panelId}
        aria-expanded={open}
        popoverTarget={supportsPopover ? panelId : undefined}
        onClick={supportsPopover ? undefined : () => setOpen((value) => !value)}
      >
        <span aria-hidden="true">?</span>
      </button>
      <div
        ref={panelRef}
        id={panelId}
        className="help-panel"
        popover={supportsPopover ? "auto" : undefined}
        hidden={supportsPopover ? undefined : !open}
        role="note"
        aria-label={`${name} help`}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        <p>{body}</p>
      </div>
    </>
  );
}
