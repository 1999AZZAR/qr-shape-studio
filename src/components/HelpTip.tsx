import { CircleHelp, X } from "lucide-react";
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
    const vv = window.visualViewport;
    const offsetTop = vv?.offsetTop ?? 0;
    const offsetLeft = vv?.offsetLeft ?? 0;
    const width = vv?.width ?? document.documentElement.clientWidth;
    const height = vv?.height ?? window.innerHeight;
    const sheet = isSheetViewport(width);
    const rect = trigger.getBoundingClientRect();
    const anchor = {
      top: rect.top - offsetTop,
      bottom: rect.bottom - offsetTop,
      left: rect.left - offsetLeft,
      right: rect.right - offsetLeft,
    };
    const dock = sheet ? document.querySelector<HTMLElement>(".dock.visible") : null;
    const dockInset = dock ? Math.min(dock.getBoundingClientRect().height, height * 0.35) : 0;
    const viewport = { width, height: Math.max(120, height - dockInset) };
    panel.toggleAttribute("data-sheet", sheet);
    panel.style.maxHeight = "";
    panel.style.width = `${Math.min(320, Math.max(120, width - EDGE * 2))}px`;
    const { top, left, maxHeight } = placePopover(
      anchor,
      { width: panel.offsetWidth, height: panel.offsetHeight },
      viewport,
    );
    panel.style.top = `${Math.max(EDGE, top) + offsetTop}px`;
    panel.style.left = `${left + offsetLeft}px`;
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
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      document.removeEventListener("focusin", handleFocus);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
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
        <CircleHelp size={16} aria-hidden="true" />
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
        <p className="help-title" aria-hidden="true">{name}</p>
        <p>{body}</p>
        <button
          className="help-close"
          type="button"
          aria-label="Close help"
          onClick={() => {
            triggerRef.current?.focus();
            close();
          }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
