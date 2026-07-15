import { useEffect, useState } from "react";
import { ExternalLink, Save, X } from "lucide-react";
import type { UnitRow } from "../units/types";
import { saveDocument, useRefreshDocuments } from "./api";
import { documentCategoryLabels, isGoogleDocumentUrl, validateDocumentDraft } from "./documentModel";
import { documentCategories, type DocumentCategory, type DocumentDraft } from "./types";

type Props = {
  open: boolean;
  initialDraft: DocumentDraft;
  units: UnitRow[];
  lockUnit?: boolean;
  onClose: () => void;
};

export function DocumentFormDrawer({ open, initialDraft, units, lockUnit = false, onClose }: Props) {
  const [draft, setDraft] = useState(initialDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = useRefreshDocuments();

  useEffect(() => {
    if (open) {
      setDraft(initialDraft);
      setError(null);
    }
  }, [initialDraft, open]);

  if (!open) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const errors = validateDocumentDraft(draft);
    if (errors.length) {
      setError(errors.join(" "));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveDocument(draft);
      await refresh();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the document link.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer document-form-drawer" aria-label={draft.documentId ? "Edit document" : "Add document"}>
        <div className="drawer-header">
          <div><h2>{draft.documentId ? "Edit document" : "Add document"}</h2><p>Store a Google Drive link; no file is uploaded to the CRM.</p></div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </div>
        <form className="drawer-form" onSubmit={submit}>
          <label><span>Unit</span>
            <select disabled={lockUnit || Boolean(draft.documentId)} value={draft.unitId} onChange={(event) => setDraft((current) => ({ ...current, unitId: event.target.value }))}>
              <option value="">Choose unit</option>
              {units.map((unit) => <option key={unit.unit_id} value={unit.unit_id}>{unit.unit_id} · {unit.tower}</option>)}
            </select>
          </label>
          <label><span>Title</span><input maxLength={160} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Registry copy" /></label>
          <label><span>Category</span>
            <select value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value as DocumentCategory }))}>
              {documentCategories.map((category) => <option key={category} value={category}>{documentCategoryLabels[category]}</option>)}
            </select>
          </label>
          <label><span>Google Drive URL</span><input type="url" maxLength={2048} value={draft.documentUrl} onChange={(event) => setDraft((current) => ({ ...current, documentUrl: event.target.value }))} placeholder="https://drive.google.com/..." /></label>
          {isGoogleDocumentUrl(draft.documentUrl) ? <a className="document-open-link" href={draft.documentUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Test link</a> : null}
          <label><span>Status</span>
            <select value={draft.documentStatus} onChange={(event) => setDraft((current) => ({ ...current, documentStatus: event.target.value as DocumentDraft["documentStatus"] }))}>
              <option value="active">Active</option><option value="needs_update">Needs update</option>
            </select>
          </label>
          <label><span>Notes (optional)</span><textarea maxLength={1000} rows={4} value={draft.notes} onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Short context only" /></label>
          {error ? <div className="form-error">{error}</div> : null}
          <div className="drawer-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={saving}><Save size={16} /> {saving ? "Saving" : "Save document"}</button></div>
        </form>
      </aside>
    </div>
  );
}
