import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** A settings group. Its content stays mounted while closed, so drafts and file inputs survive. */
export function Section({
  id,
  title,
  summary,
  problem,
  open,
  locked = false,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary?: string;
  problem?: boolean;
  open: boolean;
  locked?: boolean;
  onToggle: (id: string, open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className="section"
      data-section={id}
      open={open}
      onToggle={(event) => {
        if (!event.currentTarget.open && locked) {
          event.currentTarget.open = true;
          return;
        }
        onToggle(id, event.currentTarget.open);
      }}
    >
      <summary
        onClick={(event) => {
          if (locked) {
            event.preventDefault();
          }
        }}
      >
        <span className="section-title">{title}</span>
        <span className={problem ? "section-summary problem" : "section-summary"}>{problem ? "Needs attention" : summary}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="section-body">{children}</div>
    </details>
  );
}
