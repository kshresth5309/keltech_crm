import { useId } from "react";
import type { UnitRow } from "../units/types";

type Props = {
  label: string;
  value: string;
  units: UnitRow[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

export function UnitSearchField({
  label,
  value,
  units,
  onChange,
  placeholder = "Type a unit ID",
  disabled = false,
  className,
}: Props) {
  const listId = useId();

  return (
    <label className={className}>
      <span>{label}</span>
      <input
        type="search"
        list={listId}
        value={value}
        disabled={disabled}
        autoComplete="off"
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      <datalist id={listId}>
        {units.map((unit) => (
          <option
            key={unit.unit_id}
            value={unit.unit_id}
            label={`${unit.tower} · Floor ${unit.floor_raw || "-"}`}
          />
        ))}
      </datalist>
    </label>
  );
}
