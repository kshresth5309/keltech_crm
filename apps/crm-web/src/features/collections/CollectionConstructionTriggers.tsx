import { useState } from "react";
import { Building2, Check, RotateCcw, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { AppRole } from "../../lib/roles";
import { canManageAllCollections } from "../../lib/roles";
import { compactText, formatCurrency } from "../../lib/format";
import { paymentPlanDueAmount, paymentPlanDuePercent } from "../units/paymentPlanNormalizer";
import {
  saveCollectionConstructionTriggerDisposition,
  useCollectionConstructionTriggers,
  useRefreshCollections,
} from "./api";
import { formatDateTime, label } from "./CollectionWorklistTable";

export function CollectionConstructionTriggers({ unitId, role }: { unitId: string; role: AppRole }) {
  const triggers = useCollectionConstructionTriggers(unitId);
  const refresh = useRefreshCollections();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canReset = canManageAllCollections(role);

  if (triggers.isLoading) return <div className="loading-block">Loading construction triggers</div>;
  if (triggers.error) return <div className="form-error">{triggers.error.message}</div>;
  if (!triggers.data?.length) return null;

  async function save(triggerKey: string, dispositionStatus: "pending" | "acknowledged" | "dismissed") {
    const note = notes[triggerKey]?.trim() ?? "";
    if ((dispositionStatus === "dismissed" || dispositionStatus === "pending") && !note) {
      setError("Add a note before dismissing or resetting a construction trigger.");
      return;
    }
    setBusyKey(triggerKey);
    setError(null);
    try {
      await saveCollectionConstructionTriggerDisposition({
        trigger_key: triggerKey,
        disposition_status: dispositionStatus,
        disposition_note: note || undefined,
      });
      setNotes((current) => ({ ...current, [triggerKey]: "" }));
      await refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update construction trigger.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="collection-detail-card collection-construction-card">
      <div className="section-title-row">
        <h3><Building2 size={17} /> Construction Collection Triggers</h3>
        <span className="muted">{triggers.data.length} active</span>
      </div>
      <p className="muted">Review the milestone evidence. This inbox does not create a collection case or ledger entry automatically.</p>
      {error ? <div className="form-error">{error}</div> : null}
      <div className="collection-construction-list">
        {triggers.data.map((trigger) => {
          const dueAmount = paymentPlanDueAmount({ due_amount: trigger.due_amount, raw_values: trigger.payment_plan_raw_values });
          const duePercent = paymentPlanDuePercent({ due_percent: trigger.due_percent, raw_values: trigger.payment_plan_raw_values });
          return (
          <article className="collection-construction-trigger" key={trigger.trigger_key}>
            <div className="collection-construction-trigger-heading">
              <div>
                <strong>{trigger.milestone_label}</strong>
                <span>{compactText(trigger.payment_plan_milestone_raw)}</span>
              </div>
              <span className={`collection-trigger-chip ${trigger.disposition_status}`}>{label(trigger.disposition_status)}</span>
            </div>
            <div className="collection-construction-facts">
              <span>Completed <strong>{formatDateTime(trigger.construction_completed_at)}</strong></span>
              <span>Plan amount <strong>{formatCurrency(dueAmount)}</strong></span>
              <span>Plan percent <strong>{duePercent == null ? "-" : `${duePercent}%`}</strong></span>
            </div>
            {trigger.disposition_at ? (
              <p className="muted">Last reviewed {formatDateTime(trigger.disposition_at)} by {compactText(trigger.disposition_by_name)}</p>
            ) : null}
            {trigger.disposition_note ? <p className="collection-trigger-note">{trigger.disposition_note}</p> : null}
            <textarea
              aria-label={`Review note for ${trigger.milestone_label}`}
              rows={2}
              placeholder="Optional acknowledgement note; required for dismiss or reset"
              value={notes[trigger.trigger_key] ?? ""}
              onChange={(event) => setNotes((current) => ({ ...current, [trigger.trigger_key]: event.target.value }))}
            />
            <div className="collection-inline-actions">
              {trigger.disposition_status !== "dismissed" ? (
                <Link
                  className="primary-button compact"
                  to={`/document-generator/demand?${new URLSearchParams({
                    trigger_key: trigger.trigger_key,
                    unit_id: trigger.unit_id,
                    payment_plan_source_kind: trigger.payment_plan_source_kind,
                    payment_plan_row_id: trigger.payment_plan_row_id,
                    construction_progress_version_id: trigger.construction_progress_version_id,
                  }).toString()}`}
                >
                  Generate Demand
                </Link>
              ) : null}
              <button type="button" className="secondary-button compact" disabled={busyKey === trigger.trigger_key} onClick={() => void save(trigger.trigger_key, "acknowledged")}>
                <Check size={14} /> Acknowledge
              </button>
              <button type="button" className="secondary-button compact danger-text" disabled={busyKey === trigger.trigger_key} onClick={() => void save(trigger.trigger_key, "dismissed")}>
                <X size={14} /> Dismiss
              </button>
              {canReset && trigger.disposition_status !== "pending" ? (
                <button type="button" className="text-button" disabled={busyKey === trigger.trigger_key} onClick={() => void save(trigger.trigger_key, "pending")}>
                  <RotateCcw size={14} /> Reset
                </button>
              ) : null}
            </div>
          </article>
          );
        })}
      </div>
    </section>
  );
}
