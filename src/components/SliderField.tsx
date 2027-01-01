import type { HelpId } from "../help/content";
import { FieldHead } from "./FieldHead";

export function SliderField({
  id,
  label,
  value,
  min,
  max,
  suffix = "",
  help,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  help?: HelpId;
  onChange: (value: number) => void;
}) {
  return (
    <div className="field-group">
      <FieldHead help={help}>
        <label htmlFor={id}>{label}</label>
        <code>
          {value}
          {suffix}
        </code>
      </FieldHead>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={`${value}${suffix}`}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </div>
  );
}
