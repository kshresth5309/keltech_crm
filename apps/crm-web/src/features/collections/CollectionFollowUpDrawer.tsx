import { FormEvent, useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  cancelCollectionFollowUp,
  completeCollectionFollowUp,
  createCollectionFollowUp,
  updateCollectionFollowUp,
  useCollectionAssignableUsers,
  useRefreshCollections,
} from "./api";
import {
  createEmptyFollowUpDraft,
  validateCancellationDraft,
  validateCompletionDraft,
  validateFollowUpDraft,
} from "./collectionWorkflowModel";
import { ErrorList, Field, SelectField, formatAssignableUser } from "./CollectionProgressDrawer";
import { toLocalDateTimeValue } from "./CollectionInteractionDrawer";
import type {
  CollectionCancellationDraft,
  CollectionCompletionDraft,
  CollectionFollowUpDraft,
  CollectionFollowUpHistoryRow,
} from "./types";

type CollectionFollowUpDrawerProps = {
  open: boolean;
  unitId: string;
  initialFollowUp?: CollectionFollowUpHistoryRow | null;
  mode?: "save" | "complete" | "cancel";
  onClose: () => void;
};

export function CollectionFollowUpDrawer({
  open,
  unitId,
  initialFollowUp,
  mode = "save",
  onClose,
}: CollectionFollowUpDrawerProps) {
  const refresh = useRefreshCollections();
  const users = useCollectionAssignableUsers();
  const [draft, setDraft] = useState<CollectionFollowUpDraft>(() => draftFromFollowUp(unitId, initialFollowUp));
  const [completion, setCompletion] = useState<CollectionCompletionDraft>({ followUpId: "", completionNote: "" });
  const [cancellation, setCancellation] = useState<CollectionCancellationDraft>({ recordId: "", cancellationNote: "" });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setDraft(draftFromFollowUp(unitId, initialFollowUp));
      setCompletion({ followUpId: initialFollowUp?.id ?? "", completionNote: "" });
      setCancellation({ recordId: initialFollowUp?.id ?? "", cancellationNote: "" });
      setErrors([]);
    }
  }, [open, unitId, initialFollowUp]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation =
      mode === "complete"
        ? validateCompletionDraft(completion)
        : mode === "cancel"
          ? validateCancellationDraft(cancellation)
          : validateFollowUpDraft(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      if (mode === "complete") {
        await completeCollectionFollowUp(completion);
      } else if (mode === "cancel") {
        await cancelCollectionFollowUp(cancellation);
      } else if (draft.followUpId) {
        await updateCollectionFollowUp(draft);
      } else {
        await createCollectionFollowUp(draft);
      }
      await refresh();
      onClose();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to save collection follow-up."]);
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof CollectionFollowUpDraft>(key: K, value: CollectionFollowUpDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  const currentAssigneeIsListed = Boolean(
    draft.assignedTo && users.data?.some((user) => user.user_id === draft.assignedTo),
  );

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" aria-label={`${drawerTitle(mode, Boolean(initialFollowUp))} ${unitId}`}>
        <div className="drawer-header">
          <h2>{drawerTitle(mode, Boolean(initialFollowUp))} {unitId}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close">
            <X size={17} />
          </button>
        </div>

        <form className="drawer-form" onSubmit={handleSubmit}>
          {mode === "complete" ? (
            <label>
              <span>Completion Note</span>
              <textarea
                rows={4}
                value={completion.completionNote}
                onChange={(event) => setCompletion((current) => ({ ...current, completionNote: event.target.value }))}
              />
            </label>
          ) : mode === "cancel" ? (
            <label>
              <span>Cancellation Note</span>
              <textarea
                rows={4}
                value={cancellation.cancellationNote}
                onChange={(event) => setCancellation((current) => ({ ...current, cancellationNote: event.target.value }))}
              />
            </label>
          ) : (
            <>
              <Field label="Due At" type="datetime-local" value={draft.dueAt} onChange={(value) => update("dueAt", value)} />
              <SelectField label="Type" value={draft.followUpType} onChange={(value) => update("followUpType", value as CollectionFollowUpDraft["followUpType"])} options={["call", "whatsapp", "email", "visit", "internal_review", "other"]} />
              <label>
                <span>Assignee</span>
                <select value={draft.assignedTo} onChange={(event) => update("assignedTo", event.target.value)}>
                  <option value="">Unassigned</option>
                  {draft.assignedTo && !currentAssigneeIsListed ? (
                    <option value={draft.assignedTo}>Current assignee ({draft.assignedTo})</option>
                  ) : null}
                  {users.data?.map((user) => (
                    <option key={user.user_id} value={user.user_id}>
                      {formatAssignableUser(user)}
                    </option>
                  ))}
                </select>
              </label>
              <SelectField label="Priority" value={draft.priority} onChange={(value) => update("priority", value as CollectionFollowUpDraft["priority"])} options={["low", "normal", "high", "urgent"]} />
              <label>
                <span>Reason Note</span>
                <textarea rows={4} value={draft.reasonNote} onChange={(event) => update("reasonNote", event.target.value)} />
              </label>
            </>
          )}

          {errors.length ? <ErrorList errors={errors} /> : null}

          <button type="submit" className={mode === "cancel" ? "primary-button danger" : "primary-button"} disabled={saving}>
            {submitLabel(mode, Boolean(initialFollowUp))}
          </button>
        </form>
      </aside>
    </div>
  );
}

function draftFromFollowUp(unitId: string, source?: CollectionFollowUpHistoryRow | null): CollectionFollowUpDraft {
  if (!source) return createEmptyFollowUpDraft(unitId);
  return {
    followUpId: source.id,
    unitId,
    dueAt: toLocalDateTimeValue(source.due_at),
    followUpType: source.follow_up_type,
    assignedTo: source.assigned_to ?? "",
    priority: source.priority,
    reasonNote: source.reason_note ?? "",
  };
}

function drawerTitle(mode: CollectionFollowUpDrawerProps["mode"], isEdit: boolean) {
  if (mode === "complete") return "Complete Follow-up";
  if (mode === "cancel") return "Cancel Follow-up";
  return isEdit ? "Edit Follow-up" : "Schedule Follow-up";
}

function submitLabel(mode: CollectionFollowUpDrawerProps["mode"], isEdit: boolean) {
  if (mode === "complete") return "Complete follow-up";
  if (mode === "cancel") return "Cancel follow-up";
  return isEdit ? "Save follow-up" : "Schedule follow-up";
}
