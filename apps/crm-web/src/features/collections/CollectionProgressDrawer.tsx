import { FormEvent, useEffect, useState } from "react";
import { DetailDrawer } from "../../components/ui/DetailDrawer";
import { FormSection } from "../../components/ui/FormSection";
import { saveCollectionCaseUpdate, useCollectionAssignableUsers, useRefreshCollections } from "./api";
import { createEmptyCaseUpdateDraft, validateCollectionCaseUpdateDraft } from "./collectionWorkflowModel";
import type { CollectionCaseUpdateDraft, CollectionWorklistRow } from "./types";

type CollectionProgressDrawerProps = {
  open: boolean;
  unit: CollectionWorklistRow;
  onClose: () => void;
};

export function CollectionProgressDrawer({ open, unit, onClose }: CollectionProgressDrawerProps) {
  const refresh = useRefreshCollections();
  const users = useCollectionAssignableUsers();
  const [draft, setDraft] = useState<CollectionCaseUpdateDraft>(() => draftFromUnit(unit));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setDraft(draftFromUnit(unit));
      setErrors([]);
    }
  }, [open, unit]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateCollectionCaseUpdateDraft(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      await saveCollectionCaseUpdate(draft);
      await refresh();
      onClose();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to update collection progress."]);
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof CollectionCaseUpdateDraft>(key: K, value: CollectionCaseUpdateDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  const currentOwnerIsListed = Boolean(
    draft.ownerUserId && users.data?.some((user) => user.user_id === draft.ownerUserId),
  );

  return (
    <DetailDrawer open={open} title={`Update Progress ${unit.unit_id}`} description="Update collection ownership, state, promise and priority." onClose={onClose}>
        <form className="drawer-form" onSubmit={handleSubmit}>
          <FormSection title="Collection state" description="Changes retain the existing collection update workflow.">
          <SelectField label="Status" value={draft.collectionStatus} onChange={(value) => update("collectionStatus", value as CollectionCaseUpdateDraft["collectionStatus"])} options={["open", "in_progress", "promise_to_pay", "dispute", "on_hold", "escalated", "resolved", "closed"]} />
          <SelectField label="Stage" value={draft.collectionStage} onChange={(value) => update("collectionStage", value as CollectionCaseUpdateDraft["collectionStage"])} options={["not_started", "contacted", "promise_received", "partial_payment", "payment_received", "disputed", "escalated", "on_hold", "closed"]} />
          <SelectField label="Priority" value={draft.priority} onChange={(value) => update("priority", value as CollectionCaseUpdateDraft["priority"])} options={["low", "normal", "high", "urgent"]} />
          <label>
            <span>Owner</span>
            <select value={draft.ownerUserId} onChange={(event) => update("ownerUserId", event.target.value)}>
              <option value="">Assign to me</option>
              {draft.ownerUserId && !currentOwnerIsListed ? (
                <option value={draft.ownerUserId}>Current owner ({draft.ownerUserId})</option>
              ) : null}
              {users.data?.map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  {formatAssignableUser(user)}
                </option>
              ))}
            </select>
          </label>
          <Field label="Promised Amount" inputMode="decimal" value={draft.promisedAmount} onChange={(value) => update("promisedAmount", value)} />
          <Field label="Promised Date" type="date" value={draft.promisedDate} onChange={(value) => update("promisedDate", value)} />
          <label>
            <span>Hot Reason</span>
            <textarea rows={3} value={draft.hotReason} onChange={(event) => update("hotReason", event.target.value)} />
          </label>
          <label>
            <span>Progress Note</span>
            <textarea rows={4} value={draft.progressNote} onChange={(event) => update("progressNote", event.target.value)} />
          </label>
          </FormSection>

          {errors.length ? <ErrorList errors={errors} /> : null}

          <button type="submit" className="primary-button" disabled={saving}>
            Save progress
          </button>
        </form>
    </DetailDrawer>
  );
}

export function formatAssignableUser(user: { display_name: string | null; email: string | null; user_id: string; role: string }) {
  const name = user.display_name || user.email || user.user_id;
  return `${name} (${user.role.replace(/_/g, " ")})`;
}

function draftFromUnit(unit: CollectionWorklistRow): CollectionCaseUpdateDraft {
  return {
    ...createEmptyCaseUpdateDraft(unit.unit_id),
    collectionStatus: unit.collection_status ?? "open",
    collectionStage: unit.collection_stage ?? "not_started",
    priority: unit.priority ?? "normal",
    ownerUserId: unit.owner_user_id ?? "",
    promisedAmount: unit.promised_amount === null ? "" : String(unit.promised_amount),
    promisedDate: unit.promised_date ?? "",
    hotReason: unit.hot_reason ?? "",
    progressNote: unit.progress_note ?? "",
  };
}

export function Field({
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
      <input type={type} inputMode={inputMode} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option.replace(/_/g, " ")}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ErrorList({ errors }: { errors: string[] }) {
  return (
    <div className="form-error" role="alert">
      {errors.map((error) => (
        <div key={error}>{error}</div>
      ))}
    </div>
  );
}
