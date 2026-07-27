import { ChevronRight } from "lucide-react";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { statusLabel } from "../units/ledger";
import { StatusBadge } from "../units/StatusBadge";
import { collectionPendingAmount, isCollectionHot } from "./filtering";
import type { CollectionWorklistRow } from "./types";

type CollectionWorklistTableProps = {
  rows: CollectionWorklistRow[];
  selectedUnitId: string | null;
  emptyMessage?: string;
  onSelect: (unitId: string) => void;
};

export function CollectionWorklistTable({ rows, selectedUnitId, onSelect }: CollectionWorklistTableProps) {
  if (!rows.length) return null;

  return (
    <div className="table-shell collection-table-shell" role="region" aria-label="Collection worklist" tabIndex={0}>
      <table className="unit-table data-table collection-worklist-table" data-density="compact">
        <thead>
          <tr>
            <th>Unit</th>
            <th>Tower</th>
            <th>Customer</th>
            <th>Contact</th>
            <th>Status</th>
            <th>Funding</th>
            <th className="numeric">Pending</th>
            <th className="numeric">Receipts</th>
            <th>Latest Receipt</th>
            <th>Collection</th>
            <th>Stage</th>
            <th>Priority</th>
            <th>Construction</th>
            <th>Last Contact</th>
            <th>Next Follow-up</th>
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
                <button type="button" className="row-link-button" onClick={() => onSelect(row.unit_id)} aria-label={`View collection details for ${row.unit_id}`}>
                  {row.unit_id}
                </button>
                {isCollectionHot(row) ? <span className="collection-hot-chip">Hot</span> : null}
              </td>
              <td>{row.tower}</td>
              <td>{compactText(row.customer_display_name)}</td>
              <td>
                <ContactCell mobile={row.customer_mobile_raw} email={row.customer_email_raw} />
              </td>
              <td>
                <StatusBadge value={statusLabel(row.status_bucket)} />
              </td>
              <td>{compactText(row.funding_raw)}</td>
              <td className="numeric">{formatCurrency(collectionPendingAmount(row))}</td>
              <td className="numeric">{formatCurrency(row.receipt_credit_total)}</td>
              <td>{formatDate(row.latest_receipt_date)}</td>
              <td>{label(row.collection_status ?? "open")}</td>
              <td>{label(row.collection_stage ?? "not_started")}</td>
              <td>
                <span className={`collection-priority ${row.priority ?? "normal"}`}>
                  {label(row.priority ?? "normal")}
                </span>
              </td>
              <td>
                {row.construction_trigger_count ? (
                  <span className={`collection-trigger-chip ${row.construction_trigger_pending_count ? "pending" : "handled"}`}>
                    {row.construction_trigger_pending_count
                      ? `${row.construction_trigger_pending_count} new`
                      : `${row.construction_trigger_count} handled`}
                  </span>
                ) : (
                  <span className="muted">-</span>
                )}
              </td>
              <td>{formatDateTime(row.last_contacted_at)}</td>
              <td>{formatDateTime(row.next_follow_up_at)}</td>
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

function ContactCell({ mobile, email }: { mobile: string | null; email: string | null }) {
  if (!mobile && !email) return <span className="muted">-</span>;
  return (
    <div className="collection-contact-cell">
      {mobile ? <span>{compactText(mobile)}</span> : null}
      {email ? <span>{compactText(email)}</span> : null}
    </div>
  );
}

export function label(value: string | null | undefined) {
  return value?.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) ?? "-";
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
