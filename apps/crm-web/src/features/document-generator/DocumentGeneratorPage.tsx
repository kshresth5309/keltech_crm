import { useMemo, useState } from "react";
import { FileClock, FilePlus2, Search, ShieldAlert } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import { ActionInbox } from "../../components/ui/ActionInbox";
import { ActionInboxItem } from "../../components/ui/ActionInboxItem";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { ViewToolbar } from "../../components/ui/ViewToolbar";
import type { AppProfile } from "../auth/profile";
import { canViewDocumentGenerator } from "../../lib/roles";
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

  if (!canView) {
    return <main className="workspace normalized-module-page"><EmptyState title="Document Generator unavailable" description="Your role cannot access Document Generator." /></main>;
  }

  return (
    <main className="workspace normalized-module-page document-generator-page workflow-slice-page">
      <PageHeader eyebrow="Documents" title="Document Generator" description="Demand workflow actions, drafts, approvals, issuance readiness, and payment review." />

      <section className="development-warning">
        <ShieldAlert size={20} aria-hidden="true" />
        <div><strong>Source-derived candidates · development only</strong><span>Autofilled placeholder forms and draft DOCX generation are available for review. Legal wording, final calculations, numbering, approval, and issuance remain blocked.</span></div>
      </section>

      <ViewToolbar
        ariaLabel="Document action controls"
        search={<div className="global-search"><Search size={16} aria-hidden="true" /><input aria-label="Search document actions" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit, tower, milestone, or state" /></div>}
        filters={<label className="filter-field"><span>Action</span><select value={action} onChange={(event) => setAction(event.target.value)} aria-label="Filter by action">
          <option value="all">All actions</option>
          <option value="generate_demand">Generate demand</option>
          <option value="continue_draft">Continue draft</option>
          <option value="awaiting_approval">Awaiting approval</option>
          <option value="issue">Ready to issue</option>
          <option value="view_issued">Issued</option>
          <option value="generate_reminder">Generate reminder</option>
          <option value="review_payment">Review payment</option>
        </select></label>}
        summary={<div className="workflow-result-count"><strong>{visible.length}</strong><span>of {actions.data?.length ?? 0} actions</span></div>}
      />

      {actions.isLoading ? <LoadingState label="Loading document actions" /> : actions.error ? (
        <div className="form-error" role="alert">{actions.error.message}</div>
      ) : !visible.length ? <EmptyState title="No document actions" description="No document actions match this view." compact /> : (
        <ActionInbox ariaLabel="Document action inbox" count={visible.length} description="Demand and reminder lifecycle work">
          {visible.map((row) => <DocumentActionCard key={row.trigger_key} row={row} />)}
        </ActionInbox>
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
    <ActionInboxItem
      icon={row.next_action === "generate_demand" ? FilePlus2 : FileClock}
      eyebrow={formatAction(row.next_action)}
      title={`${row.unit_id} · ${row.milestone_label}`}
      description={`${row.tower} / Floor ${compactText(row.floor_raw)} · ${compactText(row.payment_plan_milestone_raw)}`}
      status={<StatusBadge value={row.document_state ?? "eligible"} />}
      facts={<>
        <span>Plan amount<strong>{formatCurrency(row.due_amount)}</strong></span>
        <span>Plan percent<strong>{row.due_percent == null ? "-" : `${row.due_percent}%`}</strong></span>
        <span>Eligible since<strong>{formatDate(row.became_eligible_at?.slice(0, 10))}</strong></span>
        <span>Demand state<strong>{compactText(row.demand_status)}</strong></span>
      </>}
      actions={<>
        <Link className="primary-button compact" to={`/document-generator/demand?${params.toString()}`}>{formatAction(row.next_action)}</Link>
        <Link className="secondary-button compact" to={`/units?unit=${encodeURIComponent(row.unit_id)}`}>View Unit</Link>
        <Link className="secondary-button compact" to={`/collections?unit=${encodeURIComponent(row.unit_id)}`}>Collections</Link>
        <Link className="secondary-button compact" to={`/documents?unit=${encodeURIComponent(row.unit_id)}`}>Documents</Link>
        <Link className="text-button" to={`/construction?unit=${encodeURIComponent(row.unit_id)}&milestone=${encodeURIComponent(row.milestone_id)}`}>Construction</Link>
      </>}
    />
  );
}

function formatAction(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
