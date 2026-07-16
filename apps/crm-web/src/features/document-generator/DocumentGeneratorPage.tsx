import { useMemo, useState } from "react";
import { FileClock, FilePlus2, Search, ShieldAlert } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import type { AppProfile } from "../auth/profile";
import { canViewDocumentGenerator, roleLabel } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { useDemandActionInbox } from "./api";
import type { DocumentGeneratorCandidate } from "./types";

type ShellContext = { profile: AppProfile };

export function DocumentGeneratorPage() {
  const { profile } = useOutletContext<ShellContext>();
  const canView = canViewDocumentGenerator(profile.role);
  const actions = useDemandActionInbox(canView);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("all");
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (actions.data ?? []).filter((row) => {
      if (action !== "all" && row.next_action !== action) return false;
      return !term || [row.unit_id, row.tower, row.milestone_label, row.payment_plan_milestone_raw, row.demand_status]
        .some((value) => value?.toLowerCase().includes(term));
    });
  }, [action, actions.data, search]);

  if (!canView) return <main className="workspace"><div className="loading-block">Your role cannot access Document Generator.</div></main>;

  return (
    <main className="workspace document-generator-page">
      <header className="topbar">
        <div className="page-heading dashboard-heading">
          <div><h1>Document Generator</h1><p>Demand workflow actions, drafts, approvals, issuance readiness, and payment review.</p></div>
          <span className="role-pill">{roleLabel(profile.role)}</span>
        </div>
      </header>

      <section className="development-warning">
        <ShieldAlert size={20} />
        <div><strong>Source-derived candidates · development only</strong><span>Autofilled placeholder forms and draft DOCX generation are available for review. Legal wording, final calculations, numbering, approval, and issuance remain blocked.</span></div>
      </section>

      <section className="document-generator-toolbar card-panel">
        <div className="global-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit, tower, milestone, or state" /></div>
        <select value={action} onChange={(event) => setAction(event.target.value)} aria-label="Filter by action">
          <option value="all">All actions</option>
          <option value="generate_demand">Generate demand</option>
          <option value="continue_draft">Continue draft</option>
          <option value="awaiting_approval">Awaiting approval</option>
          <option value="issue">Ready to issue</option>
          <option value="view_issued">Issued</option>
          <option value="generate_reminder">Generate reminder</option>
          <option value="review_payment">Review payment</option>
        </select>
      </section>

      {actions.isLoading ? <div className="loading-block">Loading document actions</div> : actions.error ? (
        <div className="form-error">{actions.error.message}</div>
      ) : !visible.length ? <div className="empty-panel">No document actions match this view.</div> : (
        <section className="document-action-list">
          {visible.map((row) => <DocumentActionCard key={row.trigger_key} row={row} />)}
        </section>
      )}
    </main>
  );
}
function DocumentActionCard({ row }: { row: DocumentGeneratorCandidate }) {
  const params = new URLSearchParams({
    trigger_key: row.trigger_key,
    unit_id: row.unit_id,
    payment_plan_source_kind: row.payment_plan_source_kind,
    payment_plan_row_id: row.payment_plan_row_id,
    construction_progress_version_id: row.construction_progress_version_id,
  });
  if (row.generated_document_id) params.set("document_id", row.generated_document_id);
  if (row.next_action === "generate_reminder") params.set("document_type", "reminder_1");
  if (row.demand_case_id) params.set("demand_case_id", row.demand_case_id);
  return (
    <article className="document-action-card">
      <div className="document-action-icon">{row.next_action === "generate_demand" ? <FilePlus2 size={20} /> : <FileClock size={20} />}</div>
      <div className="document-action-body">
        <div className="document-action-heading">
          <div><span className="eyebrow">{formatAction(row.next_action)}</span><h2>{row.unit_id} · {row.milestone_label}</h2><p>{row.tower} / Floor {compactText(row.floor_raw)} · {compactText(row.payment_plan_milestone_raw)}</p></div>
          <span className={`document-state-chip ${row.document_state ?? "eligible"}`}>{row.document_state ?? "eligible"}</span>
        </div>
        <div className="document-action-facts">
          <span>Plan amount<strong>{formatCurrency(row.due_amount)}</strong></span>
          <span>Plan percent<strong>{row.due_percent == null ? "-" : `${row.due_percent}%`}</strong></span>
          <span>Eligible since<strong>{formatDate(row.became_eligible_at?.slice(0, 10))}</strong></span>
          <span>Demand state<strong>{compactText(row.demand_status)}</strong></span>
        </div>
        <div className="document-action-buttons"><Link className="primary-button compact" to={`/document-generator/demand?${params.toString()}`}>{formatAction(row.next_action)}</Link></div>
      </div>
    </article>
  );
}

function formatAction(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
