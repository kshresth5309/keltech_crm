import { CheckSquare, Square } from "lucide-react";
import { formatCurrency, formatNumber } from "../../lib/format";
import { statusLabel, subStatusLabel } from "./ledger";
import { StatusBadge } from "./StatusBadge";
import type { UnitRow } from "./types";

type UnitTableProps = {
  units: UnitRow[];
  selectedUnitId: string | null;
  onSelect: (unitId: string) => void;
};

export function UnitTable({ units, selectedUnitId, onSelect }: UnitTableProps) {
  return (
    <div className="table-shell" tabIndex={0} aria-label="Scrollable unit table">
      <table className="unit-table data-table" data-density="compact">
        <thead>
          <tr>
            <th aria-label="Selected" />
            <th>Unit ID</th>
            <th>Tower</th>
            <th>Floor</th>
            <th>BHK</th>
            <th>Super Area</th>
            <th>Status</th>
            <th>Sub-status</th>
            <th className="numeric">Balance</th>
          </tr>
        </thead>
        <tbody>
          {units.map((unit) => {
            const selected = unit.unit_id === selectedUnitId;
            return (
              <tr
                key={unit.unit_id}
                className={selected ? "selected" : ""}
                onClick={() => onSelect(unit.unit_id)}
                aria-selected={selected}
              >
                <td>
                  <button type="button" className="row-select-button" aria-label={`Select unit ${unit.unit_id}`} aria-pressed={selected} onClick={(event) => { event.stopPropagation(); onSelect(unit.unit_id); }}>
                    {selected ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                </td>
                <td className="strong">{unit.unit_id}</td>
                <td>{unit.tower}</td>
                <td>{unit.floor_raw || "—"}</td>
                <td>{unit.unit_type_raw || "—"}</td>
                <td>{formatNumber(unit.super_area_sq_ft, " sq.ft.")}</td>
                <td>
                  <StatusBadge value={statusLabel(unit.status_bucket)} />
                </td>
                <td className="sub-status-cell">{subStatusLabel(unit.current_status_raw)}</td>
                <td className="numeric">{formatCurrency(unit.balance_amount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
