import { useEffect, useMemo, useState } from "react";
import { ExternalLink, FileText, History, Pencil, Plus, Search, ShieldCheck, Trash2, X } from "lucide-react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import type { AppProfile } from "../auth/profile";
import { canApproveDocumentDeletion, canContributeDocuments, canViewDocuments, roleLabel } from "../../lib/roles";
import { compactText } from "../../lib/format";
import { useUnits } from "../units/api";
import {
  requestDocumentDeletion,
  reviewDocumentDeletion,
  useDocumentDeletionQueue,
  useDocumentHistory,
  useDocumentWorkspace,
  useRefreshDocuments,
} from "./api";
import { createDocumentDraft, createEmptyDocumentDraft, documentCategoryLabels, documentStatusLabels } from "./documentModel";
import { DocumentFormDrawer } from "./DocumentFormDrawer";
import { documentCategories, type DocumentCategory, type DocumentDraft, type UnitDocumentRow } from "./types";

type ShellContext = { profile: AppProfile };

export function DocumentsPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [searchParams] = useSearchParams();
  const canView = canViewDocuments(profile.role);
  const canContribute = canContributeDocuments(profile.role);
  const canApprove = canApproveDocumentDeletion(profile.role);
  const documents = useDocumentWorkspace(canView);
  const units = useUnits();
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

  const rows = documents.data ?? [];
  const filtered = useMemo(() => rows.filter((row) => {
    const needle = search.trim().toLowerCase();
    if (needle && !`${row.unit_id} ${row.title}`.toLowerCase().includes(needle)) return false;
    if (tower && row.tower !== tower) return false;
    if (unitId && row.unit_id !== unitId) return false;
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

  if (!canView) return <main className="workspace"><div className="loading-block">Your role does not have access to Documents.</div></main>;

  async function requestDelete(row: UnitDocumentRow) {
    if (!window.confirm(`Request deletion of “${row.title}”? Admin or Management must approve it.`)) return;
    setBusyId(row.document_id); setError(null);
    try { await requestDocumentDeletion(row.document_id); await refresh(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to request deletion."); }
    finally { setBusyId(null); }
  }

  async function review(requestId: string, documentId: string, decision: "approve" | "reject") {
    setBusyId(requestId); setError(null);
    try {
      await reviewDocumentDeletion({ documentId, requestId, decision, reviewNote: reviewNotes[requestId] });
      await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to review deletion."); }
    finally { setBusyId(null); }
  }

  return (
    <main className="workspace documents-page">
      <header className="topbar documents-topbar"><div className="page-heading documents-heading"><div><h1>Documents</h1><p>Per-unit Google Drive links with version history and controlled deletion.</p></div><div className="document-header-actions">{canContribute ? <button type="button" className="primary-button" onClick={() => setDraft(createEmptyDocumentDraft(unitId))}><Plus size={16} /> Add document</button> : null}<span className="role-pill">{roleLabel(profile.role)}</span></div></div></header>

      <section className="documents-content">
        {canApprove && pendingRequests.length ? <section className="document-approval-panel card-panel"><div className="section-title-row"><div><h2><ShieldCheck size={17} /> Deletion approvals</h2><p>{pendingRequests.length} request{pendingRequests.length === 1 ? "" : "s"} waiting for Admin/Management.</p></div></div><div className="document-approval-list">{pendingRequests.map((request) => <article key={request.request_id}><div><strong>{request.unit_id} · {request.title}</strong><span>{documentCategoryLabels[request.category]} · requested by {compactText(request.requested_by_name)} on {formatDateTime(request.requested_at)}</span></div><input value={reviewNotes[request.request_id] ?? ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [request.request_id]: event.target.value }))} placeholder="Review note (optional)" /><div><button type="button" className="small-action" disabled={busyId === request.request_id} onClick={() => review(request.request_id, request.document_id, "reject")}>Reject</button><button type="button" className="small-action danger" disabled={busyId === request.request_id} onClick={() => review(request.request_id, request.document_id, "approve")}>Approve deletion</button></div></article>)}</div></section> : null}

        <section className="document-toolbar card-panel">
          <div className="global-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit or document title" /></div>
          <label className="filter-field"><span>Tower</span><select value={tower} onChange={(event) => { setTower(event.target.value); setUnitId(""); }}><option value="">All towers</option>{towers.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="filter-field"><span>Unit</span><select value={unitId} onChange={(event) => setUnitId(event.target.value)}><option value="">All units</option>{unitOptions.map((unit) => <option key={unit.unit_id} value={unit.unit_id}>{unit.unit_id}</option>)}</select></label>
          <label className="filter-field"><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value as "" | DocumentCategory)}><option value="">All categories</option>{documentCategories.map((value) => <option key={value} value={value}>{documentCategoryLabels[value]}</option>)}</select></label>
          <label className="filter-field"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="current">Current</option><option value="active">Active</option><option value="needs_update">Needs update</option><option value="archived">Archived</option><option value="all">All</option></select></label>
        </section>

        {error ? <div className="form-error">{error}</div> : null}
        {documents.isLoading ? <div className="loading-block">Loading documents</div> : documents.error ? <div className="form-error">{documents.error.message}</div> : !filtered.length ? <div className="empty-panel">No document links match this view.</div> : <div className="table-shell documents-table-shell"><table className="unit-table documents-table"><thead><tr><th>Unit</th><th>Document</th><th>Category</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead><tbody>{filtered.map((row) => <tr key={row.document_id}><td><strong className="strong">{row.unit_id}</strong><span className="ledger-row-count">{row.tower} / {row.floor_raw || "-"}</span></td><td><strong>{row.title}</strong>{row.deletion_request_status === "pending" ? <span className="document-delete-pending">Deletion pending</span> : null}</td><td>{documentCategoryLabels[row.category]}</td><td><span className={`status-badge ${row.document_status === "active" ? "success" : row.document_status === "needs_update" ? "warning" : "neutral"}`}>{documentStatusLabels[row.document_status]}</span></td><td>{formatDateTime(row.updated_at)}<span className="ledger-row-count">{compactText(row.updated_by_name)}</span></td><td><div className="document-row-actions"><button type="button" className="small-action" onClick={() => setSelectedId(row.document_id)}><FileText size={13} /> Details</button><a className="small-action" href={row.document_url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open</a>{canContribute && row.document_status !== "archived" ? <button type="button" className="small-action" onClick={() => setDraft(createDocumentDraft(row))}><Pencil size={13} /> Edit</button> : null}{canContribute && row.document_status !== "archived" && row.deletion_request_status !== "pending" ? <button type="button" className="small-action danger" disabled={busyId === row.document_id} onClick={() => requestDelete(row)}><Trash2 size={13} /> Request deletion</button> : null}</div></td></tr>)}</tbody></table></div>}
        <p className="muted document-result-count">Showing {filtered.length} of {rows.length} document links.</p>
      </section>

      {selected ? <div className="drawer-backdrop" role="presentation"><aside className="drawer document-detail-drawer" aria-label={`Document ${selected.title}`}><div className="drawer-header"><div><h2>{selected.title}</h2><p>{selected.unit_id} · {documentCategoryLabels[selected.category]}</p></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setSelectedId(null)}><X size={18} /></button></div><div className="document-detail-body"><div className="document-detail-facts"><Fact label="Status" value={documentStatusLabels[selected.document_status]} /><Fact label="Added" value={`${formatDateTime(selected.added_at)} by ${compactText(selected.added_by_name)}`} /><Fact label="Updated" value={`${formatDateTime(selected.updated_at)} by ${compactText(selected.updated_by_name)}`} /><Fact label="Notes" value={compactText(selected.notes)} /></div><a className="primary-button document-open-link" href={selected.document_url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open in Drive</a>{selected.deletion_request_status === "pending" ? <div className="read-only-note">Deletion requested by {compactText(selected.deletion_requested_by_name)}; waiting for approval.</div> : null}{canContribute ? <section className="document-history"><h3><History size={15} /> Version history</h3>{history.isLoading ? <p className="muted">Loading history</p> : (history.data ?? []).map((version) => <article key={version.version_id}><div><strong>Version {version.version_no}</strong><span>{documentStatusLabels[version.document_status]}</span></div><p>{version.title} · {documentCategoryLabels[version.category]}</p><small>{formatDateTime(version.created_at)} by {compactText(version.created_by_name)}</small></article>)}</section> : null}</div></aside></div> : null}
      {draft ? <DocumentFormDrawer open initialDraft={draft} units={units.data ?? []} onClose={() => setDraft(null)} /> : null}
    </main>
  );
}

function Fact({ label, value }: { label: string; value: string }) { return <div><span>{label}</span><strong>{value}</strong></div>; }
function formatDateTime(value: string | null | undefined) { if (!value) return "—"; const date = new Date(value); return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }); }
