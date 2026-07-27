import { useState } from "react";
import { ExternalLink, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import type { AppRole } from "../../lib/roles";
import { canContributeDocuments, canViewDocuments } from "../../lib/roles";
import { compactText } from "../../lib/format";
import type { UnitRow } from "../units/types";
import { requestDocumentDeletion, useRefreshDocuments, useUnitDocuments } from "./api";
import { createDocumentDraft, createEmptyDocumentDraft, documentCategoryLabels, documentStatusLabels } from "./documentModel";
import { DocumentFormDrawer } from "./DocumentFormDrawer";
import type { DocumentDraft } from "./types";

export function UnitDocumentsSection({ unit, role }: { unit: UnitRow; role: AppRole }) {
  const canView = canViewDocuments(role);
  const canContribute = canContributeDocuments(role);
  const documents = useUnitDocuments(unit.unit_id, canView);
  const refresh = useRefreshDocuments();
  const [draft, setDraft] = useState<DocumentDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<{ id: string; title: string } | null>(null);

  if (!canView) return null;

  async function requestDelete(documentId: string) {
    setError(null);
    try {
      await requestDocumentDeletion(documentId);
      await refresh();
      setDeleteCandidate(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to request deletion.");
    }
  }

  return (
    <section className="documents-unit-card">
      <div className="section-title-row">
        <div><h3><FileText size={16} /> Documents</h3><p>Google Drive links attached to this unit.</p></div>
        {canContribute ? <button type="button" className="secondary-button compact" onClick={() => setDraft(createEmptyDocumentDraft(unit.unit_id))}><Plus size={15} /> Add document</button> : null}
      </div>
      {documents.isLoading ? <div className="loading-block">Loading documents</div> : documents.error ? <div className="form-error">{documents.error.message}</div> : !(documents.data?.length) ? <p className="muted">No document links are attached to this unit.</p> : (
        <div className="unit-document-list">
          {documents.data.map((row) => (
            <article key={row.document_id} className={`unit-document-row ${row.document_status}`}>
              <div><strong>{row.title}</strong><span>{documentCategoryLabels[row.category]} · {documentStatusLabels[row.document_status]} · updated by {compactText(row.updated_by_name)}</span>{row.deletion_request_status === "pending" ? <small>Deletion pending Admin/Management approval</small> : null}</div>
              <div className="document-row-actions">
                <a className="small-action" href={row.document_url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open</a>
                {canContribute && row.document_status !== "archived" ? <button type="button" className="small-action" onClick={() => setDraft(createDocumentDraft(row))}><Pencil size={13} /> Edit</button> : null}
                {canContribute && row.document_status !== "archived" && row.deletion_request_status !== "pending" ? <button type="button" className="small-action danger" onClick={() => setDeleteCandidate({ id: row.document_id, title: row.title })}><Trash2 size={13} /> Request deletion</button> : null}
              </div>
            </article>
          ))}
        </div>
      )}
      {error ? <div className="form-error">{error}</div> : null}
      {draft ? <DocumentFormDrawer open initialDraft={draft} units={[unit]} lockUnit onClose={() => setDraft(null)} /> : null}
      <ConfirmDialog open={Boolean(deleteCandidate)} title="Request document deletion" description={`Send “${deleteCandidate?.title ?? "this document"}” to Admin/Management for deletion approval?`} confirmLabel="Request deletion" destructive onClose={() => setDeleteCandidate(null)} onConfirm={() => { if (deleteCandidate) void requestDelete(deleteCandidate.id); }} />
    </section>
  );
}
