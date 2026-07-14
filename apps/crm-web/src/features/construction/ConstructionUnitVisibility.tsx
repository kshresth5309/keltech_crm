import { Building2, CheckCircle2, Clock3, History, Link2, RotateCcw } from "lucide-react";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import type { CollectionConstructionTriggerRow } from "../collections/types";
import { paymentPlanDueAmount, paymentPlanDuePercent } from "../units/paymentPlanNormalizer";
import type { ConstructionHistoryRow, ConstructionWorkspaceRow } from "./types";

type ConstructionUnitVisibilityProps = {
  progress: ConstructionWorkspaceRow[];
  history: ConstructionHistoryRow[];
  triggers: CollectionConstructionTriggerRow[];
  compact?: boolean;
};

export function ConstructionUnitVisibility({
  progress,
  history,
  triggers,
  compact = false,
}: ConstructionUnitVisibilityProps) {
  if (!progress.length) return null;

  const completedCount = progress.filter((row) => row.progress_status === "completed").length;
  const pendingTriggerCount = triggers.filter((row) => row.disposition_status === "pending").length;

  return (
    <section className={`construction-visibility-card ${compact ? "compact" : ""}`}>
      <div className="section-title-row">
        <div>
          <h3><Building2 size={17} /> Construction Progress</h3>
          <p>{completedCount} of {progress.length} milestones complete</p>
        </div>
        {triggers.length ? (
          <span className={`construction-visibility-trigger-count ${pendingTriggerCount ? "pending" : "reviewed"}`}>
            {pendingTriggerCount || triggers.length} {pendingTriggerCount ? "pending" : "reviewed"} trigger{(pendingTriggerCount || triggers.length) === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>

      <div className="construction-visibility-list">
        {progress.map((row) => {
          const milestoneTriggers = triggers.filter((trigger) => trigger.milestone_id === row.milestone_id);
          return (
            <article className={`construction-visibility-row ${row.progress_status}`} key={row.milestone_id}>
              <span className="construction-visibility-status-icon" aria-hidden="true">
                {row.progress_status === "completed" ? <CheckCircle2 size={17} /> : row.progress_status === "reopened" ? <RotateCcw size={17} /> : <Clock3 size={17} />}
              </span>
              <div className="construction-visibility-copy">
                <strong>{row.milestone_label}</strong>
                <span>
                  {row.progress_status === "completed"
                    ? `Completed ${formatDate(row.effective_at)}`
                    : row.progress_status === "reopened"
                      ? `Reopened ${formatDate(row.effective_at)}`
                      : "Not started"}
                  {row.actor_display_name ? ` by ${row.actor_display_name}` : ""}
                </span>
                {row.progress_note ? <small>{row.progress_note}</small> : null}
              </div>
              <span className={`mapping-badge ${row.payment_link_status}`}>
                <Link2 size={13} /> {row.payment_link_status === "no_link" ? "No payment link" : `${row.payment_link_status} link`}
              </span>
              {milestoneTriggers.map((trigger) => (
                <TriggerEvidence key={trigger.trigger_key} trigger={trigger} />
              ))}
            </article>
          );
        })}
      </div>

      {!compact && history.length ? (
        <div className="construction-visibility-history">
          <div className="construction-visibility-history-title"><History size={15} /> Audit history</div>
          {history.slice(0, 8).map((entry) => (
            <div className="construction-visibility-history-row" key={entry.progress_version_id}>
              <strong>{entry.milestone_label}</strong>
              <span>{entry.progress_status === "completed" ? "Completed" : "Reopened"} · version {entry.version_no}</span>
              <span>{formatDate(entry.recorded_at)} · {compactText(entry.actor_display_name)}</span>
              {entry.correction_reason ? <small>{entry.correction_reason}</small> : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function TriggerEvidence({ trigger }: { trigger: CollectionConstructionTriggerRow }) {
  const amount = paymentPlanDueAmount({ due_amount: trigger.due_amount, raw_values: trigger.payment_plan_raw_values });
  const percent = paymentPlanDuePercent({ due_percent: trigger.due_percent, raw_values: trigger.payment_plan_raw_values });

  return (
    <div className="construction-visibility-evidence">
      <span className={`collection-trigger-chip ${trigger.disposition_status}`}>{trigger.disposition_status}</span>
      <span>{compactText(trigger.payment_plan_milestone_raw)}</span>
      <strong>{formatCurrency(amount)}{percent == null ? "" : ` · ${percent}%`}</strong>
    </div>
  );
}
