import { useState } from "react";
import { ArrowLeft, CalendarPlus } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import type { AppRole } from "../../lib/roles";
import { canManageReceipts } from "../../lib/roles";
import { compactText, formatCurrency, formatNumber } from "../../lib/format";
import { ExpandableSection } from "../units/ExpandableSection";
import { SourceTraceBlock } from "../units/SourceTraceBlock";
import { ledgerTotal, paymentPlanDueAmount, statusLabel } from "../units/ledger";
import { demandColumns, paymentPlanColumns, receiptColumns } from "../units/ledgerColumns";
import { LedgerMiniTable } from "../units/LedgerMiniTable";
import { StatusBadge } from "../units/StatusBadge";
import { useLedgerUnitDetail } from "./api";
import { ConstructionUnitVisibility } from "../construction/ConstructionUnitVisibility";
import { ReceiptWorkflowDrawer } from "../receipts/ReceiptWorkflowDrawer";
import type { LedgerUnitSummary } from "./types";

type LedgerUnitPanelProps = {
  unit: LedgerUnitSummary | null;
  role: AppRole;
  onBack?: () => void;
};

export function LedgerUnitPanel({ unit, role, onBack }: LedgerUnitPanelProps) {
  const detail = useLedgerUnitDetail(unit?.unit_id ?? null, role);
  const [receiptOpen, setReceiptOpen] = useState(false);

  if (!unit) {
    return (
      <aside className="ledger-unit-panel empty">
        <EmptyState compact title="Select a ledger row" description="Choose a unit or ledger row to inspect its ledger detail." />
      </aside>
    );
  }

  const demandTotal = ledgerTotal(detail.data?.demands ?? [], "demand_amount");
  const receiptTotal = ledgerTotal(detail.data?.receipts ?? [], "credit_amount");
  const paymentPlanTotal = (detail.data?.paymentPlan ?? []).reduce(
    (sum, row) => sum + (paymentPlanDueAmount(row) ?? 0),
    0,
  );

  return (
    <aside className="ledger-unit-panel">
      <header className="detail-header">
        <button type="button" className="mobile-detail-back" onClick={onBack} aria-label="Back to ledger list">
          <ArrowLeft size={16} />
          Ledger list
        </button>
        <div>
          <div className="title-row">
            <h2>{unit.unit_id}</h2>
            <StatusBadge value={statusLabel(unit.status_bucket)} />
          </div>
          <p>
            Tower {unit.tower} / Floor {compactText(unit.floor_raw)} / {formatNumber(unit.super_area_sq_ft, " sq.ft.")}
          </p>
        </div>
        <div className="detail-actions">
          <Link className="secondary-button compact" to={`/units?unit=${encodeURIComponent(unit.unit_id)}`}>View Unit</Link>
          {canManageReceipts(role) ? (
            <button type="button" className="secondary-button compact" onClick={() => setReceiptOpen(true)}>
              <CalendarPlus size={15} />
              Record Receipt
            </button>
          ) : null}
        </div>
      </header>

      {detail.isLoading ? (
        <LoadingState label="Loading ledger detail" compact />
      ) : detail.error ? (
        <div className="form-error" role="alert">{detail.error.message}</div>
      ) : (
        <>
          <section className="metric-grid ledger-panel-metrics">
            <div className="metric-card red">
              <span>Demand</span>
              <strong>{formatCurrency(demandTotal)}</strong>
            </div>
            <div className="metric-card blue">
              <span>Receipts</span>
              <strong>{formatCurrency(receiptTotal)}</strong>
            </div>
            <div className="metric-card green">
              <span>Balance</span>
              <strong>{formatCurrency(unit.balance_amount)}</strong>
            </div>
            <div className="metric-card amber">
              <span>Plan</span>
              <strong>{formatCurrency(paymentPlanTotal)}</strong>
            </div>
          </section>

          <section className="ledger-sections">
            <ExpandableSection
              title="Demands"
              count={detail.data?.demands.length ?? 0}
              totalLabel={`Total ${formatCurrency(demandTotal)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.demands ?? []}
                columns={demandColumns}
                emptyText="No demand rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
            <ExpandableSection
              title="Receipts"
              count={detail.data?.receipts.length ?? 0}
              totalLabel={`Total ${formatCurrency(receiptTotal)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.receipts ?? []}
                columns={receiptColumns}
                emptyText="No receipt rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
            <ExpandableSection
              title="Payment Plan"
              count={detail.data?.paymentPlan.length ?? 0}
              totalLabel={`Total ${formatCurrency(paymentPlanTotal)}`}
            >
              <LedgerMiniTable
                rows={detail.data?.paymentPlan ?? []}
                columns={paymentPlanColumns}
                emptyText="No payment plan rows captured for this unit."
                rowKey={(row) => row.id}
              />
            </ExpandableSection>
          </section>

          <ConstructionUnitVisibility
            compact
            progress={detail.data?.constructionProgress ?? []}
            history={detail.data?.constructionHistory ?? []}
            triggers={detail.data?.constructionTriggers ?? []}
          />

          <SourceTraceBlock unit={unit} />
        </>
      )}
      <ReceiptWorkflowDrawer
        open={receiptOpen}
        unitId={unit.unit_id}
        onClose={() => setReceiptOpen(false)}
      />
    </aside>
  );
}
