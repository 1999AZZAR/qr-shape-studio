import type { HelpId } from "../help/content";
import { NumberField } from "./NumberField";

export function SizeField(props: {
  id: string;
  label: string;
  value: string;
  error: string | null;
  help?: HelpId;
  onChange: (value: string) => void;
}) {
  return <NumberField {...props} min={128} max={4096} step={128} />;
}
