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
  if (!rows.length) return <div className="loading-block">No ledger units match the current filters</div>;

  return (
    <div className="table-shell ledger-table-shell">
      <table className="unit-table ledger-summary-table">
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
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.unit_id}
              className={row.unit_id === selectedUnitId ? "selected" : undefined}
              onClick={() => onSelect(row.unit_id)}
            >
              <td className="strong">{row.unit_id}</td>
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
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
