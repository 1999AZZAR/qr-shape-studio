import type { ReactNode } from "react";
import type { HelpId } from "../help/content";
import { HelpTip } from "./HelpTip";

/** Heading row for a field. The help trigger stays outside the label so it never joins the field name. */
export function FieldHead({ help, children }: { help?: HelpId; children: ReactNode }) {
  return (
    <div className="field-head">
      {children}
      {help ? <HelpTip topic={help} /> : null}
    </div>
  );
}

/** Visible heading for a fieldset whose (screen-reader only) legend already names the group. */
export function GroupHead({ title, help }: { title: string; help?: HelpId }) {
  return (
    <>
      <legend className="sr-only">{title}</legend>
      <FieldHead help={help}>
        <span aria-hidden="true">{title}</span>
      </FieldHead>
    </>
  );
}
