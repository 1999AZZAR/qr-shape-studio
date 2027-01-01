import type { ReactNode } from "react";
import type { HelpId } from "../help/content";
import { GroupHead } from "./FieldHead";

export interface Choice<T extends string | number> {
  value: T;
  label: string;
  detail?: string;
  graphic?: ReactNode;
}

export function Segmented<T extends string | number>({
  title,
  help,
  options,
  value,
  className = "segmented",
  onChange,
}: {
  title: string;
  help?: HelpId;
  options: ReadonlyArray<Choice<T>>;
  value: T;
  className?: string;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="field-group">
      <GroupHead title={title} help={help} />
      <div className={className}>
        {options.map((option) => (
          <button aria-pressed={value === option.value} key={option.value} onClick={() => onChange(option.value)} type="button">
            {option.graphic}
            <span>{option.label}</span>
            {option.detail ? <small>{option.detail}</small> : null}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
