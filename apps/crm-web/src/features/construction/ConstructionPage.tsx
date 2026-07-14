import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  History,
  Link2,
  RotateCcw,
  Save,
  Search,
  Settings2,
  X,
} from "lucide-react";
import type { AppProfile } from "../auth/profile";
import {
  canManageConstructionConfiguration,
  canManageConstructionProgress,
  canViewConstruction,
  roleLabel,
} from "../../lib/roles";
import { formatCurrency, formatDate } from "../../lib/format";
import {
  recordConstructionProgress,
  reviewConstructionPaymentLink,
  saveConstructionMilestone,
  useConstructionHistory,
  useConstructionMilestoneCatalog,
  useConstructionPaymentMappings,
  useConstructionWorkspace,
  useRefreshConstruction,
} from "./api";
import {
  filterConstructionRows,
  floorOptions,
  naturalCompare,
  nextConstructionSelection,
  selectAllVisibleUnits,
} from "./constructionWorkflowModel";
import type {
  ConstructionPaymentPlanMappingRow,
  ConstructionMilestoneCatalogRow,
  ConstructionProgressStatus,
  ConstructionSelection,
  ConstructionWorkspaceRow,
} from "./types";

type ShellContext = { profile: AppProfile };

export function ConstructionPage() {
  const { profile } = useOutletContext<ShellContext>();
  const canView = canViewConstruction(profile.role);
  const canManageProgress = canManageConstructionProgress(profile.role);
  const canConfigure = canManageConstructionConfiguration(profile.role);
  const workspace = useConstructionWorkspace(canView);
  const mappings = useConstructionPaymentMappings(canConfigure);
  const milestoneCatalog = useConstructionMilestoneCatalog(canConfigure);
  const refresh = useRefreshConstruction();
  const [selection, setSelection] = useState<ConstructionSelection>({ milestoneId: "", tower: "", floor: "", unitIds: [] });
  const [status, setStatus] = useState<"all" | ConstructionProgressStatus>("all");
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [historyUnit, setHistoryUnit] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showConfiguration, setShowConfiguration] = useState(false);

  const rows = workspace.data ?? [];
  const milestones = useMemo(() => uniqueMilestones(rows), [rows]);

  useEffect(() => {
    if (!selection.milestoneId && milestones[0]) {
      setSelection((current) => ({ ...current, milestoneId: milestones[0].milestone_id }));
    }
  }, [milestones, selection.milestoneId]);

  const milestoneRows = rows.filter((row) => row.milestone_id === selection.milestoneId);
  const towers = Array.from(new Set(milestoneRows.map((row) => row.tower))).sort(naturalCompare);
  const floors = floorOptions(milestoneRows, selection.tower);
  const visibleRows = filterConstructionRows(milestoneRows, {
    tower: selection.tower,
    floor: selection.floor,
    status,
    search,
  });
  const selectedRows = milestoneRows.filter((row) => selection.unitIds.includes(row.unit_id));
  const completed = milestoneRows.filter((row) => row.progress_status === "completed").length;
  const reopened = milestoneRows.filter((row) => row.progress_status === "reopened").length;
  const linked = milestoneRows.filter((row) => row.approved_payment_link_count > 0).length;
  const percent = milestoneRows.length ? Math.round((completed / milestoneRows.length) * 100) : 0;
  const history = useConstructionHistory(historyUnit, selection.milestoneId || null);

  if (!canView) {
    return <main className="workspace"><div className="loading-block">Your role does not have access to Construction Progress.</div></main>;
  }

  async function submit(action: "complete" | "reopen") {
    setMessage(null);
    setError(null);
    if (!selection.milestoneId || !selection.tower || selection.unitIds.length === 0) {
      setError("Choose a milestone, tower, and at least one unit.");
      return;
    }
    if (action === "reopen" && !reason.trim()) {
      setError("A correction reason is required when reopening progress.");
      return;
    }
    setIsSaving(true);
    try {
      const result = await recordConstructionProgress({
        action,
        milestoneId: selection.milestoneId,
        tower: selection.tower,
        floor: selection.floor,
        unitIds: selection.unitIds,
        note,
        reason,
        effectiveAt: new Date().toISOString(),
      });
      await refresh();
      setSelection((current) => ({ ...current, unitIds: [] }));
      setNote("");
      setReason("");
      setMessage(`${result.changed_count} unit${result.changed_count === 1 ? "" : "s"} updated; ${result.unchanged_count} unchanged.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update construction progress.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="workspace construction-page">
      <header className="topbar construction-topbar">
        <div className="page-heading construction-heading">
          <div>
            <h1>Construction Progress</h1>
            <p>Track milestone completion by tower, floor, and unit with full correction history.</p>
          </div>
          <div className="construction-header-actions">
            {canConfigure && (
              <button type="button" className="secondary-button" onClick={() => setShowConfiguration((value) => !value)}>
                <Settings2 size={16} /> Configuration
              </button>
            )}
            <span className="role-pill">{roleLabel(profile.role)}</span>
          </div>
        </div>
      </header>

      {workspace.isLoading ? <div className="loading-block">Loading construction workspace</div> : workspace.error ? (
        <div className="form-error">{workspace.error instanceof Error ? workspace.error.message : "Unable to load construction progress"}</div>
      ) : (
        <>
          <section className="metric-grid construction-metrics">
            <Metric label="Tracked Units" value={String(milestoneRows.length)} detail="Current milestone scope" />
            <Metric label="Completed" value={String(completed)} detail={`${percent}% complete`} tone="green" />
            <Metric label="Remaining" value={String(milestoneRows.length - completed)} detail={`${reopened} reopened`} tone="amber" />
            <Metric label="Payment Linked" value={String(linked)} detail="Approved mappings" tone="blue" />
          </section>

          <section className="construction-selector card-panel">
            <div className="construction-step">
              <span>1</span><label>Milestone</label>
              <select value={selection.milestoneId} onChange={(event) => setSelection((current) => nextConstructionSelection(current, { milestoneId: event.target.value }))}>
                {milestones.map((milestone) => <option key={milestone.milestone_id} value={milestone.milestone_id}>{milestone.milestone_label}</option>)}
              </select>
            </div>
            <div className="construction-step">
              <span>2</span><label>Tower</label>
              <select value={selection.tower} onChange={(event) => setSelection((current) => nextConstructionSelection(current, { tower: event.target.value }))}>
                <option value="">Choose tower</option>
                {towers.map((tower) => <option key={tower} value={tower}>{tower}</option>)}
              </select>
            </div>
            <div className="construction-step">
              <span>3</span><label>Floor</label>
              <select disabled={!selection.tower} value={selection.floor} onChange={(event) => setSelection((current) => nextConstructionSelection(current, { floor: event.target.value }))}>
                <option value="">All floors</option>
                {floors.map((floor) => <option key={floor} value={floor}>{floor === "__missing__" ? "Floor not set" : floor}</option>)}
              </select>
            </div>
            <div className="construction-step construction-unit-step"><span>4</span><label>Units</label><strong>{selection.unitIds.length} selected</strong></div>
          </section>

          <section className="construction-work-grid">
            <div className="construction-checklist card-panel">
              <div className="construction-toolbar">
                <div className="global-search construction-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search unit" /></div>
                <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
                  <option value="all">All statuses</option><option value="not_started">Not started</option><option value="completed">Completed</option><option value="reopened">Reopened</option>
                </select>
                <button type="button" className="secondary-button" disabled={!visibleRows.length} onClick={() => setSelection((current) => ({ ...current, unitIds: selectAllVisibleUnits(current.unitIds, visibleRows) }))}>Select visible</button>
                <button type="button" className="text-button" onClick={() => setSelection((current) => ({ ...current, unitIds: [] }))}>Clear</button>
              </div>
              {!selection.tower ? <div className="empty-panel">Choose a tower to start the unit checklist.</div> : !visibleRows.length ? <div className="empty-panel">No units match the current filters.</div> : (
                <div className="construction-unit-list">
                  {visibleRows.map((row) => (
                    <label className={`construction-unit-row ${row.progress_status}`} key={row.unit_id}>
                      <input type="checkbox" checked={selection.unitIds.includes(row.unit_id)} onChange={(event) => setSelection((current) => ({
                        ...current,
                        unitIds: event.target.checked ? Array.from(new Set([...current.unitIds, row.unit_id])) : current.unitIds.filter((id) => id !== row.unit_id),
                      }))} />
                      <div><strong>{row.unit_id}</strong><span>{row.floor_raw || "Floor not set"} · {row.unit_status_raw || "No unit status"}</span></div>
                      <StatusBadge status={row.progress_status} />
                      <span className={`mapping-badge ${row.payment_link_status}`}><Link2 size={13} />{row.payment_link_status === "no_link" ? "No link" : row.payment_link_status}</span>
                      <button type="button" className="icon-button" title="View history" onClick={(event) => { event.preventDefault(); setHistoryUnit(row.unit_id); }}><History size={16} /></button>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <aside className="construction-action-panel card-panel">
              <div><span className="eyebrow">Selected scope</span><h2>{selectedRows.length} unit{selectedRows.length === 1 ? "" : "s"}</h2><p>{selection.tower || "No tower"}{selection.floor ? ` · ${selection.floor === "__missing__" ? "Floor not set" : `Floor ${selection.floor}`}` : " · All floors"}</p></div>
              <label>Progress note<textarea rows={4} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Inspection or completion note" /></label>
              <label>Correction reason<textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required only when reopening" /></label>
              {message && <div className="form-success">{message}</div>}
              {error && <div className="form-error">{error}</div>}
              {canManageProgress ? (
                <div className="construction-action-buttons">
                  <button type="button" className="primary-button" disabled={isSaving || !selection.unitIds.length} onClick={() => submit("complete")}><CheckCircle2 size={16} /> Mark complete</button>
                  <button type="button" className="secondary-button danger" disabled={isSaving || !selection.unitIds.length} onClick={() => submit("reopen")}><RotateCcw size={16} /> Reopen / correct</button>
                </div>
              ) : <div className="read-only-note"><ClipboardCheck size={17} /> CRM staff have read-only construction access.</div>}
            </aside>
          </section>

          {showConfiguration && canConfigure && <ConstructionConfiguration milestones={milestones} catalog={milestoneCatalog.data ?? []} mappings={mappings.data ?? []} refresh={refresh} />}
        </>
      )}

      {historyUnit && <HistoryDrawer unitId={historyUnit} rows={history.data ?? []} loading={history.isLoading} onClose={() => setHistoryUnit(null)} />}
    </main>
  );
}

function Metric({ label, value, detail, tone = "neutral" }: { label: string; value: string; detail: string; tone?: string }) {
  return <div className={`metric-card construction-metric ${tone}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>;
}

function StatusBadge({ status }: { status: ConstructionProgressStatus }) {
  return <span className={`construction-status ${status}`}>{status.replace("_", " ")}</span>;
}

function HistoryDrawer({ unitId, rows, loading, onClose }: { unitId: string; rows: ReturnType<typeof useConstructionHistory>["data"] extends infer _ ? import("./types").ConstructionHistoryRow[] : never; loading: boolean; onClose: () => void }) {
  return <div className="drawer-backdrop" onMouseDown={onClose}><aside className="workflow-drawer construction-history-drawer" onMouseDown={(event) => event.stopPropagation()}>
    <header className="drawer-header"><div><span className="eyebrow">Construction history</span><h2>{unitId}</h2></div><button type="button" className="icon-button" onClick={onClose}><X size={18} /></button></header>
    <div className="drawer-body">{loading ? <div className="loading-block">Loading history</div> : !rows.length ? <div className="empty-panel">No progress has been recorded for this milestone.</div> : <div className="construction-history-list">{rows.map((row) => <article key={row.progress_version_id} className="construction-history-item"><div><StatusBadge status={row.progress_status} /><span>Version {row.version_no} · {row.version_status}</span></div><strong>{formatDate(row.effective_at)}</strong><p>{row.progress_note || row.correction_reason || "No note recorded"}</p><small>{row.actor_display_name || "Unknown actor"} · recorded {formatDate(row.recorded_at)} · {row.tower_snapshot}/{row.floor_raw_snapshot || "no floor"}</small></article>)}</div>}</div>
  </aside></div>;
}

function ConstructionConfiguration({ milestones, catalog, mappings, refresh }: { milestones: ConstructionWorkspaceRow[]; catalog: ConstructionMilestoneCatalogRow[]; mappings: ConstructionPaymentPlanMappingRow[]; refresh: () => Promise<unknown> }) {
  const [tab, setTab] = useState<"milestones" | "mappings">("milestones");
  const [mappingSearch, setMappingSearch] = useState("");
  const constructionMappings = mappings.filter((row) => {
    const text = `${row.milestone_raw} ${row.unit_id} ${row.tower}`.toLowerCase();
    const looksConstruction = /slab|construction|super.?structure|tile|paint|possession|roof/i.test(row.milestone_raw);
    return looksConstruction && (!mappingSearch.trim() || text.includes(mappingSearch.trim().toLowerCase()));
  }).slice(0, 150);
  return <section className="construction-configuration card-panel">
    <header><div><span className="eyebrow">Admin / management</span><h2>Construction configuration</h2></div><div className="segmented-control"><button type="button" className={tab === "milestones" ? "active" : ""} onClick={() => setTab("milestones")}>Milestones</button><button type="button" className={tab === "mappings" ? "active" : ""} onClick={() => setTab("mappings")}>Payment mappings</button></div></header>
    {tab === "milestones" ? <MilestoneEditor milestones={catalog} refresh={refresh} /> : <div><div className="global-search mapping-search"><Search size={16} /><input value={mappingSearch} onChange={(event) => setMappingSearch(event.target.value)} placeholder="Search construction payment rows" /></div><p className="configuration-help">Only explicit approvals can create collection-trigger candidates. Raw payment-plan rows are never changed.</p><div className="mapping-review-list">{constructionMappings.map((row) => <MappingReviewRow key={`${row.payment_plan_source_kind}-${row.payment_plan_row_id}`} row={row} milestones={milestones} refresh={refresh} />)}</div></div>}
  </section>;
}

function MilestoneEditor({ milestones, refresh }: { milestones: ConstructionMilestoneCatalogRow[]; refresh: () => Promise<unknown> }) {
  const [selectedId, setSelectedId] = useState(milestones[0]?.milestone_id ?? "new");
  const selected = milestones.find((item) => item.milestone_id === selectedId);
  const [code, setCode] = useState(""); const [label, setLabel] = useState(""); const [description, setDescription] = useState(""); const [order, setOrder] = useState(0); const [collectionRelevant, setCollectionRelevant] = useState(false); const [isActive, setIsActive] = useState(true); const [changeNote, setChangeNote] = useState(""); const [feedback, setFeedback] = useState<string | null>(null);
  useEffect(() => { setLabel(selected?.milestone_label ?? ""); setOrder(selected?.display_order ?? 0); setCollectionRelevant(selected?.collection_relevant ?? false); setIsActive(selected?.is_active ?? true); setDescription(selected?.milestone_description ?? ""); setChangeNote(""); }, [selectedId, selected]);
  async function save() { setFeedback(null); try { await saveConstructionMilestone({ milestone_id: selectedId === "new" ? undefined : selectedId, code: selectedId === "new" ? code : undefined, label, description, display_order: order, is_active: isActive, collection_relevant: collectionRelevant, change_note: changeNote }); await refresh(); setFeedback("Milestone version saved."); } catch (caught) { setFeedback(caught instanceof Error ? caught.message : "Unable to save milestone"); } }
  return <div className="milestone-editor"><label>Milestone<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}><option value="new">New milestone</option>{milestones.map((item) => <option key={item.milestone_id} value={item.milestone_id}>{item.milestone_label}</option>)}</select></label>{selectedId === "new" && <label>Code<input value={code} onChange={(event) => setCode(event.target.value)} placeholder="external_plaster" /></label>}<label>Label<input value={label} onChange={(event) => setLabel(event.target.value)} /></label><label>Description<input value={description} onChange={(event) => setDescription(event.target.value)} /></label><label>Display order<input type="number" value={order} onChange={(event) => setOrder(Number(event.target.value))} /></label><label className="check-field"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} /> Active</label><label className="check-field"><input type="checkbox" checked={collectionRelevant} onChange={(event) => setCollectionRelevant(event.target.checked)} /> Collection relevant</label><label>Change note<input value={changeNote} onChange={(event) => setChangeNote(event.target.value)} /></label><button type="button" className="primary-button" onClick={save}><Save size={16} /> Save version</button>{feedback && <span>{feedback}</span>}</div>;
}

function MappingReviewRow({ row, milestones, refresh }: { row: ConstructionPaymentPlanMappingRow; milestones: ConstructionWorkspaceRow[]; refresh: () => Promise<unknown> }) {
  const [milestoneId, setMilestoneId] = useState(row.milestone_id || milestones[0]?.milestone_id || "");
  const [note, setNote] = useState(row.review_note || ""); const [saving, setSaving] = useState(false); const [error, setError] = useState<string | null>(null);
  async function review(reviewStatus: "approved" | "rejected") { setSaving(true); setError(null); try { await reviewConstructionPaymentLink({ payment_plan_source_kind: row.payment_plan_source_kind, payment_plan_row_id: row.payment_plan_row_id, milestone_id: milestoneId, review_status: reviewStatus, match_method: "manual", confidence: "manual_review", review_note: note || (reviewStatus === "rejected" ? "Rejected during mapping review" : undefined) }); await refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to review mapping"); } finally { setSaving(false); } }
  return <article className="mapping-review-row"><div><strong>{row.milestone_raw}</strong><span>{row.unit_id} · {row.tower}/{row.floor_raw || "no floor"} · {formatCurrency(row.due_amount)}</span><small>{row.payment_plan_source_kind.replace("_", " ")} · {row.review_status}</small></div><select value={milestoneId} onChange={(event) => setMilestoneId(event.target.value)}>{milestones.map((milestone) => <option key={milestone.milestone_id} value={milestone.milestone_id}>{milestone.milestone_label}</option>)}</select><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Review note" /><div><button type="button" className="small-action" disabled={saving || !milestoneId} onClick={() => review("approved")}><CheckCircle2 size={14} /> Approve</button><button type="button" className="small-action danger" disabled={saving || !milestoneId} onClick={() => review("rejected")}><AlertTriangle size={14} /> Reject</button></div>{error && <span className="form-error">{error}</span>}</article>;
}

function uniqueMilestones(rows: ConstructionWorkspaceRow[]) {
  const byId = new Map<string, ConstructionWorkspaceRow>();
  for (const row of rows) if (!byId.has(row.milestone_id)) byId.set(row.milestone_id, row);
  return Array.from(byId.values()).sort((left, right) => left.display_order - right.display_order || naturalCompare(left.milestone_label, right.milestone_label));
}
