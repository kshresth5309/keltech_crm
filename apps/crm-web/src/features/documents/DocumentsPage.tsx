import { useEffect, useMemo, useState } from "react";
import { ExternalLink, FileText, History, Pencil, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DetailDrawer } from "../../components/ui/DetailDrawer";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { ViewToolbar } from "../../components/ui/ViewToolbar";
import type { AppProfile } from "../auth/profile";
import { canApproveDocumentDeletion, canContributeDocuments, canViewDocuments } from "../../lib/roles";
import { compactText } from "../../lib/format";
import { useUnits } from "../units/api";
import { requestDocumentDeletion, reviewDocumentDeletion, useDocumentDeletionQueue, useDocumentHistory, useDocumentWorkspace, useRefreshDocuments } from "./api";
import { createDocumentDraft, createEmptyDocumentDraft, documentCategoryLabels, documentStatusLabels, matchesUnitSearch } from "./documentModel";
import { DocumentFormDrawer } from "./DocumentFormDrawer";
import { documentCategories, type DocumentCategory, type DocumentDraft, type UnitDocumentRow } from "./types";
import { UnitSearchField } from "./UnitSearchField";

type ShellContext = { profile: AppProfile };

export function DocumentsPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [searchParams] = useSearchParams();
  const canView = canViewDocuments(profile.role);
  const canContribute = canContributeDocuments(profile.role);
  const canApprove = canApproveDocumentDeletion(profile.role);
  const documents = useDocumentWorkspace(canView);
  const units = useUnits(profile.role);
  const deletionQueue = useDocumentDeletionQueue(canApprove);
  const refresh = useRefreshDocuments();
  const [search, setSearch] = useState("");
  const [tower, setTower] = useState("");
  const [unitId, setUnitId] = useState(() => searchParams.get("unit") ?? "");
  const [category, setCategory] = useState<"" | DocumentCategory>("");
  const [status, setStatus] = useState("current");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DocumentDraft | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [deleteCandidate, setDeleteCandidate] = useState<UnitDocumentRow | null>(null);

  const rows = documents.data ?? [];
  const filtered = useMemo(() => rows.filter((row) => {
    const needle = search.trim().toLowerCase();
    if (needle && !`${row.unit_id} ${row.title}`.toLowerCase().includes(needle)) return false;
    if (tower && row.tower !== tower) return false;
    if (unitId && !matchesUnitSearch(row.unit_id, unitId)) return false;
    if (category && row.category !== category) return false;
    if (status === "current" && row.document_status === "archived") return false;
    if (status !== "current" && status !== "all" && row.document_status !== status) return false;
    return true;
  }), [category, rows, search, status, tower, unitId]);
  const selected = rows.find((row) => row.document_id === selectedId) ?? null;
  const history = useDocumentHistory(selectedId, canContribute);
  const towers = Array.from(new Set(rows.map((row) => row.tower))).sort();
  const unitOptions = (units.data ?? []).filter((unit) => !tower || unit.tower === tower);
  const pendingRequests = (deletionQueue.data ?? []).filter((request) => request.request_status === "pending");

  useEffect(() => {
    if (selectedId && !rows.some((row) => row.document_id === selectedId)) setSelectedId(null);
  }, [rows, selectedId]);

  if (!canView) return <main className="workspace normalized-module-page"><EmptyState title="Documents unavailable" description="Your role does not have access to Documents." /></main>;

  async function requestDelete(row: UnitDocumentRow) {
    setBusyId(row.document_id);
    setError(null);
    try {
      await requestDocumentDeletion(row.document_id);
      await refresh();
      setDeleteCandidate(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to request deletion.");
    } finally {
      setBusyId(null);
    }
  }

  async function review(requestId: string, documentId: string, decision: "approve" | "reject") {
    setBusyId(requestId);
    setError(null);
    try {
      await reviewDocumentDeletion({ documentId, requestId, decision, reviewNote: reviewNotes[requestId] });
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to review deletion.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="workspace normalized-module-page documents-page workflow-slice-page">
      <PageHeader eyebrow="Records" title="Documents" description="Per-unit Google Drive links with version history and controlled deletion." actions={canContribute ? <button type="button" className="primary-button compact" onClick={() => setDraft(createEmptyDocumentDraft(unitId))}><Plus size={16} /> Add document</button> : undefined} />

      {canApprove && pendingRequests.length ? <DeletionApprovals requests={pendingRequests} busyId={busyId} notes={reviewNotes} onNoteChange={(requestId, value) => setReviewNotes((current) => ({ ...current, [requestId]: value }))} onReview={review} /> : null}

      <ViewToolbar
        ariaLabel="Document view controls"
        search={<div className="global-search"><Search size={16} aria-hidden="true" /><input aria-label="Search documents" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit or document title" /></div>}
        filters={<div className="filters document-filter-grid" data-view-filters="documents">
          <label className="filter-field"><span>Tower</span><select value={tower} onChange={(event) => { setTower(event.target.value); setUnitId(""); }}><option value="">All towers</option>{towers.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <UnitSearchField className="filter-field" label="Unit" value={unitId} units={unitOptions} placeholder="Search unit ID" onChange={setUnitId} />
          <label className="filter-field"><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value as "" | DocumentCategory)}><option value="">All categories</option>{documentCategories.map((value) => <option key={value} value={value}>{documentCategoryLabels[value]}</option>)}</select></label>
          <label className="filter-field"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="current">Current</option><option value="active">Active</option><option value="needs_update">Needs update</option><option value="archived">Archived</option><option value="all">All</option></select></label>
        </div>}
        summary={<div className="workflow-result-count"><strong>{filtered.length}</strong><span>of {rows.length} document links</span></div>}
      />

      {error ? <div className="form-error" role="alert">{error}</div> : null}
      {documents.isLoading ? <LoadingState label="Loading documents" /> : documents.error ? <div className="form-error" role="alert">{documents.error.message}</div> : !filtered.length ? <EmptyState compact title="No document links" description="No document links match this view." /> : (
        <DocumentTable rows={filtered} canContribute={canContribute} busyId={busyId} onDetails={setSelectedId} onEdit={(row) => setDraft(createDocumentDraft(row))} onDelete={setDeleteCandidate} />
      )}

      <DetailDrawer open={Boolean(selected)} title={selected?.title ?? "Document"} description={selected ? `${selected.unit_id} · ${documentCategoryLabels[selected.category]}` : undefined} onClose={() => setSelectedId(null)}>
        {selected ? <DocumentDetail selected={selected} canContribute={canContribute} history={history} /> : null}
      </DetailDrawer>
      {draft ? <DocumentFormDrawer open initialDraft={draft} units={units.data ?? []} onClose={() => setDraft(null)} /> : null}
      <ConfirmDialog open={Boolean(deleteCandidate)} title="Request document deletion" description={`Request deletion of “${deleteCandidate?.title ?? "this document"}”? Admin or Management must approve it.`} confirmLabel="Request deletion" destructive busy={Boolean(deleteCandidate && busyId === deleteCandidate.document_id)} onClose={() => setDeleteCandidate(null)} onConfirm={() => { if (deleteCandidate) void requestDelete(deleteCandidate); }} />
    </main>
  );
}

function DocumentTable({ rows, canContribute, busyId, onDetails, onEdit, onDelete }: { rows: UnitDocumentRow[]; canContribute: boolean; busyId: string | null; onDetails: (id: string) => void; onEdit: (row: UnitDocumentRow) => void; onDelete: (row: UnitDocumentRow) => void }) {
  return <div className="table-shell documents-table-shell" role="region" aria-label="Documents" tabIndex={0}><table className="unit-table data-table documents-table" data-density="compact"><thead><tr><th>Unit</th><th>Document</th><th>Category</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead><tbody>{rows.map((row) => <tr key={row.document_id}><td><Link className="row-link-button" to={`/units?unit=${encodeURIComponent(row.unit_id)}`}>{row.unit_id}</Link><span className="ledger-row-count">{row.tower} / {row.floor_raw || "-"}</span></td><td><strong>{row.title}</strong>{row.deletion_request_status === "pending" ? <span className="document-delete-pending">Deletion pending</span> : null}</td><td>{documentCategoryLabels[row.category]}</td><td><StatusBadge value={documentStatusLabels[row.document_status]} /></td><td>{formatDateTime(row.updated_at)}<span className="ledger-row-count">{compactText(row.updated_by_name)}</span></td><td><div className="document-row-actions"><button type="button" className="small-action" onClick={() => onDetails(row.document_id)}><FileText size={13} /> Details</button><a className="small-action" href={row.document_url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open</a>{canContribute && row.document_status !== "archived" ? <button type="button" className="small-action" onClick={() => onEdit(row)}><Pencil size={13} /> Edit</button> : null}{canContribute && row.document_status !== "archived" && row.deletion_request_status !== "pending" ? <button type="button" className="small-action danger" disabled={busyId === row.document_id} onClick={() => onDelete(row)}><Trash2 size={13} /> Request deletion</button> : null}</div></td></tr>)}</tbody></table></div>;
}

function DocumentDetail({ selected, canContribute, history }: { selected: UnitDocumentRow; canContribute: boolean; history: ReturnType<typeof useDocumentHistory> }) {
  return <div className="document-detail-body"><div className="document-detail-facts"><Fact label="Status" value={documentStatusLabels[selected.document_status]} /><Fact label="Added" value={`${formatDateTime(selected.added_at)} by ${compactText(selected.added_by_name)}`} /><Fact label="Updated" value={`${formatDateTime(selected.updated_at)} by ${compactText(selected.updated_by_name)}`} /><Fact label="Notes" value={compactText(selected.notes)} /></div><div className="workflow-context-links"><a className="primary-button compact" href={selected.document_url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open in Drive</a><Link className="secondary-button compact" to={`/units?unit=${encodeURIComponent(selected.unit_id)}`}>View Unit</Link><Link className="secondary-button compact" to={`/collections?unit=${encodeURIComponent(selected.unit_id)}`}>Collections</Link></div>{selected.deletion_request_status === "pending" ? <div className="read-only-note">Deletion requested by {compactText(selected.deletion_requested_by_name)}; waiting for approval.</div> : null}{canContribute ? <section className="document-history"><h3><History size={15} /> Version history</h3>{history.isLoading ? <LoadingState compact label="Loading history" /> : (history.data ?? []).map((version) => <article key={version.version_id}><div><strong>Version {version.version_no}</strong><StatusBadge value={documentStatusLabels[version.document_status]} /></div><p>{version.title} · {documentCategoryLabels[version.category]}</p><small>{formatDateTime(version.created_at)} by {compactText(version.created_by_name)}</small></article>)}</section> : <div className="read-only-note">Version history is read-only for your role.</div>}</div>;
}

function DeletionApprovals({ requests, busyId, notes, onNoteChange, onReview }: { requests: NonNullable<ReturnType<typeof useDocumentDeletionQueue>["data"]>; busyId: string | null; notes: Record<string, string>; onNoteChange: (id: string, value: string) => void; onReview: (requestId: string, documentId: string, decision: "approve" | "reject") => Promise<void> }) {
  return <section className="document-approval-panel card-panel"><div className="section-title-row"><div><h2><ShieldCheck size={17} /> Deletion approvals</h2><p>{requests.length} request{requests.length === 1 ? "" : "s"} waiting for Admin/Management.</p></div></div><div className="document-approval-list">{requests.map((request) => <article key={request.request_id}><div><strong>{request.unit_id} · {request.title}</strong><span>{documentCategoryLabels[request.category]} · requested by {compactText(request.requested_by_name)} on {formatDateTime(request.requested_at)}</span></div><input aria-label={`Review note for ${request.title}`} value={notes[request.request_id] ?? ""} onChange={(event) => onNoteChange(request.request_id, event.target.value)} placeholder="Review note (optional)" /><div><button type="button" className="small-action" disabled={busyId === request.request_id} onClick={() => void onReview(request.request_id, request.document_id, "reject")}>Reject</button><button type="button" className="small-action danger" disabled={busyId === request.request_id} onClick={() => void onReview(request.request_id, request.document_id, "approve")}>Approve deletion</button></div></article>)}</div></section>;
}

function Fact({ label, value }: { label: string; value: string }) { return <div><span>{label}</span><strong>{value}</strong></div>; }
function formatDateTime(value: string | null | undefined) { if (!value) return "—"; const date = new Date(value); return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }); }
