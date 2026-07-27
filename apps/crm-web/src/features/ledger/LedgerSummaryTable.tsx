import { ChevronRight } from "lucide-react";
import { compactText, formatCurrency, formatDate, formatNumber } from "../../lib/format";
import { statusLabel, subStatusLabel } from "../units/ledger";
import { StatusBadge } from "../units/StatusBadge";
import type { LedgerUnitSummary } from "./types";

type LedgerSummaryTableProps = {
  rows: LedgerUnitSummary[];
  selectedUnitId: string | null;
  onSelect: (unitId: string) => void;
};

export function LedgerSummaryTable({ rows, selectedUnitId, onSelect }: LedgerSummaryTableProps) {
  return (
    <div className="table-shell ledger-table-shell" role="region" aria-label="Ledger unit summary" tabIndex={0}>
      <table className="unit-table data-table ledger-summary-table" data-density="compact">
        <thead>
          <tr>
            <th>Unit</th>
            <th>Tower</th>
            <th>Status</th>
            <th>Sub-status</th>
            <th>Funding</th>
            <th className="numeric">Super Area</th>
            <th className="numeric">Demand</th>
            <th className="numeric">Receipts</th>
            <th className="numeric">Balance</th>
            <th className="numeric">Plan Rows</th>
            <th>Latest Receipt</th>
            <th>Source</th>
            <th><span className="sr-only">Open details</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.unit_id}
              className={row.unit_id === selectedUnitId ? "selected" : undefined}
            >
              <td className="strong">
                <button type="button" className="row-link-button" onClick={() => onSelect(row.unit_id)} aria-label={`View ledger details for ${row.unit_id}`}>
                  {row.unit_id}
                </button>
              </td>
              <td>{row.tower}</td>
              <td>
                <StatusBadge value={statusLabel(row.status_bucket)} />
              </td>
              <td className="sub-status-cell">{subStatusLabel(row.current_status_raw)}</td>
              <td>{compactText(row.funding_raw)}</td>
              <td className="numeric">{formatNumber(row.super_area_sq_ft, " sq.ft.")}</td>
              <td className="numeric">
                {formatCurrency(row.demand_total)}
                <span className="ledger-row-count">{row.demand_row_count} rows</span>
              </td>
              <td className="numeric">
                {formatCurrency(row.receipt_credit_total)}
                <span className="ledger-row-count">{row.receipt_row_count} rows</span>
              </td>
              <td className="numeric">{formatCurrency(row.balance_amount)}</td>
              <td className="numeric">{row.payment_plan_row_count}</td>
              <td>{formatDate(row.latest_receipt_date)}</td>
              <td className="ledger-source-compact">{row.source_sheet}</td>
              <td className="row-action-cell">
                <button type="button" className="row-select-button" onClick={() => onSelect(row.unit_id)} aria-label={`Open ${row.unit_id}`}>
                  <ChevronRight size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
