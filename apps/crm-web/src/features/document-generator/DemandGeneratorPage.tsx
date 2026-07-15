import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, FileWarning, Save, ShieldAlert } from "lucide-react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import type { AppProfile } from "../auth/profile";
import { canEditDemandDocuments, canReviewDemandDocuments, roleLabel } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { createDemandDraft, saveDemandDraft, useDemandGeneratorContext, useGeneratedDocument, useRefreshDocumentGenerator } from "./api";
import { validateDevelopmentDraft } from "./documentWorkflowModel";
import type { DevelopmentDemandDraft } from "./types";

type ShellContext = { profile: AppProfile };

export function DemandGeneratorPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const triggerKey = params.get("trigger_key");
  const initialDocumentId = params.get("document_id");
  const [documentId, setDocumentId] = useState(initialDocumentId);
  const context = useDemandGeneratorContext(triggerKey, canEditDemandDocuments(profile.role));
  const document = useGeneratedDocument(documentId, true);
  const refresh = useRefreshDocumentGenerator();
  const [draft, setDraft] = useState<DevelopmentDemandDraft>({ customerDisplayName: "", paymentMilestone: "", manualNote: "", overrideReason: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const values = document.data?.final_values;
    if (values) {
      setDraft({
        customerDisplayName: String(values["customer.display_name"] ?? ""),
        paymentMilestone: String(values["payment_plan.milestone_raw"] ?? ""),
        manualNote: String(values["demand.manual_note"] ?? ""),
        overrideReason: String(document.data?.override_map["reason"] ?? ""),
      });
    } else if (context.data) {
      setDraft((current) => ({ ...current, customerDisplayName: context.data?.customer_name_masked ?? "", paymentMilestone: context.data?.payment_plan_milestone_raw ?? "" }));
    }
  }, [context.data, document.data]);

  const validation = useMemo(() => validateDevelopmentDraft(draft), [draft]);
  const finalValues = useMemo(() => ({
    "customer.display_name": draft.customerDisplayName.trim(),
    "payment_plan.milestone_raw": draft.paymentMilestone.trim(),
    "demand.manual_note": draft.manualNote.trim(),
  }), [draft]);

  if (!canEditDemandDocuments(profile.role)) return <main className="workspace"><div className="loading-block">Your role cannot create or edit demand documents.</div></main>;
  if (!triggerKey) return <main className="workspace"><div className="form-error">A stable trigger_key is required. Open this page from an eligible collection action.</div></main>;

  async function save() {
    setBusy(true); setMessage(null); setError(null);
    try {
      if (!documentId) {
        const result = await createDemandDraft(triggerKey!, finalValues);
        setDocumentId(result.document_id);
        const nextParams = new URLSearchParams(params);
        nextParams.set("document_id", result.document_id);
        navigate(`/document-generator/demand?${nextParams.toString()}`, { replace: true });
        setMessage(result.result === "created" ? "Development draft created." : "Existing draft opened.");
      } else {
        const result = await saveDemandDraft(documentId, finalValues, draft.overrideReason.trim() ? { reason: draft.overrideReason.trim() } : {});
        setMessage(result.result === "unchanged" ? "No material changes to save." : `Draft version ${result.version_no} saved.`);
      }
      await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save draft."); }
    finally { setBusy(false); }
  }

  const row = context.data;
  return (
    <main className="workspace demand-generator-page">
      <header className="topbar"><div className="page-heading dashboard-heading"><div><Link className="text-button" to="/document-generator"><ArrowLeft size={15} /> Document Generator</Link><h1>Demand Generator</h1><p>Editable, versioned workflow draft for {row?.unit_id ?? params.get("unit_id") ?? "the selected unit"}.</p></div><span className="role-pill">{roleLabel(profile.role)}</span></div></header>
      <section className="development-warning"><ShieldAlert size={20} /><div><strong>{row?.preview_notice ?? "NOT AN APPROVED LETTER"}</strong><span>DOCX generation and final issuance are intentionally blocked until approved template materials and business rules are supplied.</span></div></section>

      {context.isLoading ? <div className="loading-block">Loading verified demand context</div> : context.error ? <div className="form-error">{context.error.message}</div> : !row ? <div className="form-error">This trigger is no longer eligible or is not available to your role.</div> : (
        <div className="demand-generator-grid">
          <div className="demand-editor-column">
            <section className="card-panel source-context-band"><div className="section-title-row"><h2>Source context</h2><span className="document-state-chip eligible">immutable evidence</span></div><div className="source-context-grid"><span>Unit<strong>{row.unit_id}</strong></span><span>Tower / floor<strong>{row.tower} / {compactText(row.floor_raw)}</strong></span><span>Construction milestone<strong>{row.milestone_label}</strong></span><span>Completed<strong>{formatDate(row.construction_completed_at?.slice(0, 10))}</strong></span><span>Payment-plan source<strong>{row.payment_plan_source_kind}</strong></span><span>Source row ID<strong>{row.payment_plan_row_id}</strong></span></div></section>

            <section className="card-panel demand-form"><div className="section-title-row"><h2>Development placeholder fields</h2><span className="muted">Template v1 · development</span></div>
              <label>Customer display name<span>Source: masked CRM read contract</span><input value={draft.customerDisplayName} onChange={(event) => setDraft({ ...draft, customerDisplayName: event.target.value })} /></label>
              <label>Payment milestone wording<span>Source: immutable payment-plan snapshot</span><textarea rows={3} value={draft.paymentMilestone} onChange={(event) => setDraft({ ...draft, paymentMilestone: event.target.value })} /></label>
              <label>Draft note<span>Development-only free text; not legal wording</span><textarea rows={4} value={draft.manualNote} onChange={(event) => setDraft({ ...draft, manualNote: event.target.value })} /></label>
              <label>Override reason<span>Required later for material identity, address, date, or financial overrides</span><textarea rows={2} value={draft.overrideReason} onChange={(event) => setDraft({ ...draft, overrideReason: event.target.value })} /></label>
            </section>

            <section className="card-panel calculation-shell"><div className="section-title-row"><h2>Calculation foundation</h2><span className="document-state-chip blocked">blocked</span></div><div className="calculation-row"><span>Source milestone amount</span><strong>{formatCurrency(row.due_amount)}</strong></div><div className="calculation-row"><span>Source due percent</span><strong>{row.due_percent == null ? "-" : `${row.due_percent}%`}</strong></div><p className="muted">Taxes, interest, late fees, prior unpaid inclusion, credits, due-date rules, and net demand are not inferred. The database snapshot is marked manual review until approved rules arrive.</p></section>
          </div>

          <aside className="demand-preview-column">
            <section className="card-panel structured-preview"><div className="section-title-row"><h2>Structured preview fixture</h2><FileWarning size={18} /></div><div className="preview-watermark">NOT AN APPROVED LETTER</div><p><strong>Unit:</strong> {row.unit_id}</p><p><strong>Customer:</strong> {compactText(draft.customerDisplayName)}</p><p><strong>Milestone:</strong> {compactText(draft.paymentMilestone)}</p><p><strong>Source amount:</strong> {formatCurrency(row.due_amount)}</p>{draft.manualNote ? <p className="preview-note">{draft.manualNote}</p> : null}<p className="muted">This fixture validates the workflow shell only. It is not legal wording and cannot be generated as DOCX or issued.</p></section>
            <section className="card-panel validation-panel"><div className="section-title-row"><h2>Validation</h2><span className="document-state-chip blocked">{validation.state.replace("_", " ")}</span></div>{validation.messages.map((item) => <p key={item}><FileWarning size={14} /> {item}</p>)}</section>
            <section className="card-panel workflow-actions"><button type="button" className="primary-button" disabled={busy} onClick={() => void save()}><Save size={16} /> {documentId ? "Save draft version" : "Create development draft"}</button>{message ? <p className="success-message"><CheckCircle2 size={15} /> {message}</p> : null}{error ? <div className="form-error">{error}</div> : null}<button type="button" className="secondary-button" disabled>Generate DOCX · blocked</button><button type="button" className="secondary-button" disabled>Submit for approval · blocked</button>{canReviewDemandDocuments(profile.role) ? <button type="button" className="secondary-button" disabled>Approve · blocked</button> : null}<button type="button" className="secondary-button" disabled>Record issuance · blocked</button><p className="muted">Issuance metadata fields and guarded operations exist in the foundation, but development previews are rejected by the database.</p></section>
          </aside>
        </div>
      )}
    </main>
  );
}
