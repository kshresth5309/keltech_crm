import { ChevronRight } from "lucide-react";
import { compactText, formatCurrency, formatDate, formatPercent } from "../../lib/format";
import {
  demandBaseAmount,
  demandGstAmount,
  demandGstRate,
  demandServiceTaxAmount,
  demandTotalAmount,
  formatRawValues,
  normalizePaymentPlan,
  paymentPlanBucketLabel,
  paymentPlanConfidenceLabel,
  paymentPlanConstructionStageLabel,
  paymentPlanDueAmount,
  paymentPlanDuePercent,
  receiptCreditAmount,
  receiptDebitAmount,
  receiptModeOfPayment,
  receiptTotalReceivedAmount,
  statusLabel,
} from "../units/ledger";
import { StatusBadge } from "../units/StatusBadge";
import type {
  LedgerDemandRow,
  LedgerPaymentPlanRow,
  LedgerReceiptRow,
  LedgerRow,
  LedgerTab,
} from "./types";

type LedgerRowsTableProps = {
  tab: Exclude<LedgerTab, "summary">;
  rows: LedgerRow[];
  selectedUnitId: string | null;
  onSelectUnit: (unitId: string) => void;
};

export function LedgerRowsTable({ tab, rows, selectedUnitId, onSelectUnit }: LedgerRowsTableProps) {
  return (
    <div className="table-shell ledger-table-shell" role="region" aria-label={`${tab} ledger rows`} tabIndex={0}>
      <table className="unit-table data-table ledger-row-table" data-density="compact">
        <thead>
          <tr>
            <th>Unit</th>
            <th>Tower</th>
            <th>Status</th>
            <th className="numeric">#</th>
            {tab === "demands" ? <DemandHeader /> : null}
            {tab === "receipts" ? <ReceiptHeader /> : null}
            {tab === "paymentPlan" ? <PaymentPlanHeader /> : null}
            <th>Source</th>
            <th>Source Values</th>
            <th><span className="sr-only">Open details</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={row.unit_id === selectedUnitId ? "selected" : undefined}
            >
              <td className="strong">
                <button type="button" className="row-link-button" onClick={() => onSelectUnit(row.unit_id)} aria-label={`View ledger details for ${row.unit_id}`}>
                  {row.unit_id}
                </button>
              </td>
              <td>{row.tower}</td>
              <td>
                <StatusBadge value={statusLabel(row.status_bucket)} />
              </td>
              <td className="numeric">{row.sequence_no}</td>
              {tab === "demands" ? <DemandCells row={row as LedgerDemandRow} /> : null}
              {tab === "receipts" ? <ReceiptCells row={row as LedgerReceiptRow} /> : null}
              {tab === "paymentPlan" ? <PaymentPlanCells row={row as LedgerPaymentPlanRow} /> : null}
              <td className="ledger-source-cell">{ledgerSource(row)}</td>
              <td className="ledger-source-values-cell">{formatRawValues(row.raw_values)}</td>
              <td className="row-action-cell">
                <button type="button" className="row-select-button" onClick={() => onSelectUnit(row.unit_id)} aria-label={`Open ${row.unit_id}`}>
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

function DemandHeader() {
  return (
    <>
      <th>Section</th>
      <th>Demand Date</th>
      <th className="numeric">Charge</th>
      <th className="numeric">Service Tax</th>
      <th className="numeric">GST %</th>
      <th className="numeric">GST</th>
      <th className="numeric">Total</th>
    </>
  );
}

function DemandCells({ row }: { row: LedgerDemandRow }) {
  return (
    <>
      <td>{compactText(row.section_raw)}</td>
      <td>{formatDate(row.demand_date)}</td>
      <td className="numeric">{formatCurrency(demandBaseAmount(row))}</td>
      <td className="numeric">{formatCurrency(demandServiceTaxAmount(row))}</td>
      <td className="numeric">{formatPercent(demandGstRate(row))}</td>
      <td className="numeric">{formatCurrency(demandGstAmount(row))}</td>
      <td className="numeric">{formatCurrency(demandTotalAmount(row))}</td>
    </>
  );
}

function ReceiptHeader() {
  return (
    <>
      <th>Receipt Date</th>
      <th>Mode of Payment</th>
      <th className="numeric">Debit</th>
      <th className="numeric">Credit</th>
      <th className="numeric">Total Received</th>
    </>
  );
}

function ReceiptCells({ row }: { row: LedgerReceiptRow }) {
  return (
    <>
      <td>{formatDate(row.receipt_date)}</td>
      <td>{receiptModeOfPayment(row)}</td>
      <td className="numeric">{formatCurrency(receiptDebitAmount(row))}</td>
      <td className="numeric">{formatCurrency(receiptCreditAmount(row))}</td>
      <td className="numeric">{formatCurrency(receiptTotalReceivedAmount(row))}</td>
    </>
  );
}

function PaymentPlanHeader() {
  return (
    <>
      <th>Plan</th>
      <th>Due Date</th>
      <th>Original Milestone</th>
      <th>Normalized Bucket</th>
      <th>Construction Stage</th>
      <th className="numeric">Due %</th>
      <th>Basis</th>
      <th className="numeric">Base</th>
      <th className="numeric">Service Tax</th>
      <th className="numeric">GST %</th>
      <th className="numeric">GST</th>
      <th className="numeric">Total</th>
      <th className="numeric">Due Amount</th>
      <th>Confidence</th>
      <th>Review Reason</th>
    </>
  );
}

function PaymentPlanCells({ row }: { row: LedgerPaymentPlanRow }) {
  const normalized = normalizePaymentPlan(row);

  return (
    <>
      <td>{compactText(normalized.planName)}</td>
      <td>{formatDate(normalized.dueDate)}</td>
      <td className="ledger-source-values-cell">{row.milestone_raw}</td>
      <td>{paymentPlanBucketLabel(row)}</td>
      <td>{paymentPlanConstructionStageLabel(row)}</td>
      <td className="numeric">{formatPercent(paymentPlanDuePercent(row))}</td>
      <td>{compactText(normalized.basis)}</td>
      <td className="numeric">{formatCurrency(normalized.baseAmount)}</td>
      <td className="numeric">{formatCurrency(normalized.serviceTaxAmount)}</td>
      <td className="numeric">{formatPercent(normalized.gstPercent)}</td>
      <td className="numeric">{formatCurrency(normalized.gstAmount)}</td>
      <td className="numeric">{formatCurrency(normalized.totalAmount ?? paymentPlanDueAmount(row))}</td>
      <td className="numeric">{formatCurrency(paymentPlanDueAmount(row))}</td>
      <td>{paymentPlanConfidenceLabel(row)}</td>
      <td>{compactText(normalized.reviewReason)}</td>
    </>
  );
}

function ledgerSource(row: { source_kind?: string | null; source_file: string; source_sheet: string; source_row: number | null }) {
  const sourceRow = row.source_row ? `row ${row.source_row}` : "row -";
  const sourceKind = row.source_kind?.startsWith("operational") ? "operational" : "imported";
  return `${sourceKind}: ${row.source_file} / ${row.source_sheet} / ${sourceRow}`;
}
