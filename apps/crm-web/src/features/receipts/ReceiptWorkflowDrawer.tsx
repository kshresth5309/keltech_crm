import { FormEvent, useEffect, useState } from "react";
import { X } from "lucide-react";
import { createOperationalReceipt, updateOperationalReceipt, useRefreshReceiptWorkflow } from "./api";
import { createEmptyReceiptDraft, validateReceiptDraft } from "./receiptWorkflowModel";
import type { ReceiptWorkflowDraft } from "./types";

type ReceiptWorkflowDrawerProps = {
  open: boolean;
  unitId: string;
  initialDraft?: ReceiptWorkflowDraft | null;
  onClose: () => void;
};

export function ReceiptWorkflowDrawer({ open, unitId, initialDraft, onClose }: ReceiptWorkflowDrawerProps) {
  const refresh = useRefreshReceiptWorkflow();
  const [draft, setDraft] = useState<ReceiptWorkflowDraft>(() => initialDraft ?? createEmptyReceiptDraft(unitId));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const isEdit = Boolean(draft.receiptId);

  useEffect(() => {
    if (open) {
      setDraft(initialDraft ?? createEmptyReceiptDraft(unitId));
      setErrors([]);
    }
  }, [open, unitId, initialDraft]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateReceiptDraft(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      if (draft.receiptId) {
        await updateOperationalReceipt(draft);
      } else {
        await createOperationalReceipt(draft);
      }
      await refresh();
      onClose();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to save receipt."]);
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof ReceiptWorkflowDraft>(key: K, value: ReceiptWorkflowDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" aria-label={`${isEdit ? "Edit receipt" : "Add receipt"} ${unitId}`}>
        <div className="drawer-header">
          <h2>{isEdit ? "Edit Receipt" : "Add Receipt"} {unitId}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close">
            <X size={17} />
          </button>
        </div>

        <form className="drawer-form" onSubmit={handleSubmit}>
          <Field
            label="Receipt Date"
            type="date"
            value={draft.receiptDate}
            onChange={(value) => update("receiptDate", value)}
          />
          <Field
            label="Receipt No."
            value={draft.receiptNoRaw}
            onChange={(value) => update("receiptNoRaw", value)}
          />
          <Field
            label="Mode of Payment"
            value={draft.modeOfPaymentRaw}
            onChange={(value) => update("modeOfPaymentRaw", value)}
          />
          <Field
            label="Debit"
            inputMode="decimal"
            value={draft.debitAmount}
            onChange={(value) => update("debitAmount", value)}
          />
          <Field
            label="Credit"
            inputMode="decimal"
            value={draft.creditAmount}
            onChange={(value) => update("creditAmount", value)}
          />
          <Field
            label="Total Received"
            inputMode="decimal"
            value={draft.totalReceivedAmount}
            onChange={(value) => update("totalReceivedAmount", value)}
          />
          <label>
            <span>Receipt Note</span>
            <textarea
              rows={4}
              value={draft.receiptNote}
              onChange={(event) => update("receiptNote", event.target.value)}
            />
          </label>

          {errors.length ? (
            <div className="form-error">
              {errors.map((error) => (
                <div key={error}>{error}</div>
              ))}
            </div>
          ) : null}

          <button type="submit" className="primary-button" disabled={saving}>
            {isEdit ? "Save receipt" : "Add receipt"}
          </button>
        </form>
      </aside>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  inputMode?: "decimal" | "numeric" | "text";
}) {
  return (
    <label>
      <span>{label}</span>
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
