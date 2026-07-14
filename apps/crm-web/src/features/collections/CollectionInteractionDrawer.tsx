import { FormEvent, useEffect, useState } from "react";
import { X } from "lucide-react";
import { createCollectionInteraction, updateCollectionInteraction, useRefreshCollections } from "./api";
import { createEmptyInteractionDraft, validateInteractionDraft } from "./collectionWorkflowModel";
import { ErrorList, Field, SelectField } from "./CollectionProgressDrawer";
import type { CollectionInteractionDraft, CollectionInteractionHistoryRow } from "./types";

type CollectionInteractionDrawerProps = {
  open: boolean;
  unitId: string;
  initialInteraction?: CollectionInteractionHistoryRow | null;
  onClose: () => void;
};

export function CollectionInteractionDrawer({
  open,
  unitId,
  initialInteraction,
  onClose,
}: CollectionInteractionDrawerProps) {
  const refresh = useRefreshCollections();
  const [draft, setDraft] = useState<CollectionInteractionDraft>(() => draftFromInteraction(unitId, initialInteraction));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setDraft(draftFromInteraction(unitId, initialInteraction));
      setErrors([]);
    }
  }, [open, unitId, initialInteraction]);

  if (!open) return null;

  const isEdit = Boolean(initialInteraction);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateInteractionDraft(draft);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors([]);
    try {
      if (draft.interactionId) {
        await updateCollectionInteraction(draft);
      } else {
        await createCollectionInteraction(draft);
      }
      await refresh();
      onClose();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unable to save collection conversation."]);
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof CollectionInteractionDraft>(key: K, value: CollectionInteractionDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" aria-label={`${isEdit ? "Edit" : "Record"} collection conversation for ${unitId}`}>
        <div className="drawer-header">
          <h2>{isEdit ? "Edit Conversation" : "Record Conversation"} {unitId}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close">
            <X size={17} />
          </button>
        </div>

        <form className="drawer-form" onSubmit={handleSubmit}>
          <Field label="Contacted At" type="datetime-local" value={draft.contactedAt} onChange={(value) => update("contactedAt", value)} />
          <SelectField label="Channel" value={draft.channel} onChange={(value) => update("channel", value as CollectionInteractionDraft["channel"])} options={["phone", "whatsapp", "email", "sms", "office_visit", "site_visit", "other"]} />
          <SelectField label="Direction" value={draft.direction} onChange={(value) => update("direction", value as CollectionInteractionDraft["direction"])} options={["outbound", "inbound"]} />
          <Field label="Contacted Party" value={draft.contactedPartyRaw} onChange={(value) => update("contactedPartyRaw", value)} />
          <SelectField label="Outcome" value={draft.outcome} onChange={(value) => update("outcome", value as CollectionInteractionDraft["outcome"])} options={["connected", "no_answer", "switched_off", "callback_requested", "promise_to_pay", "dispute", "paid_claimed", "wrong_number", "other"]} />
          <label>
            <span>Conversation Note</span>
            <textarea rows={4} value={draft.conversationNote} onChange={(event) => update("conversationNote", event.target.value)} />
          </label>
          <Field label="Promised Amount" inputMode="decimal" value={draft.promisedAmount} onChange={(value) => update("promisedAmount", value)} />
          <Field label="Promised Date" type="date" value={draft.promisedDate} onChange={(value) => update("promisedDate", value)} />
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={draft.followUpRequired}
              onChange={(event) => update("followUpRequired", event.target.checked)}
            />
            <span>Follow-up required</span>
          </label>
          <Field label="Suggested Follow-up" type="datetime-local" value={draft.suggestedFollowUpAt} onChange={(value) => update("suggestedFollowUpAt", value)} />

          {errors.length ? <ErrorList errors={errors} /> : null}

          <button type="submit" className="primary-button" disabled={saving}>
            {isEdit ? "Save conversation" : "Record conversation"}
          </button>
        </form>
      </aside>
    </div>
  );
}

function draftFromInteraction(unitId: string, source?: CollectionInteractionHistoryRow | null): CollectionInteractionDraft {
  if (!source) return createEmptyInteractionDraft(unitId);
  return {
    interactionId: source.id,
    unitId,
    contactedAt: toLocalDateTimeValue(source.contacted_at),
    channel: source.channel,
    direction: source.direction,
    contactedPartyRaw: source.contacted_party_raw ?? "",
    outcome: source.outcome,
    conversationNote: source.conversation_note,
    promisedAmount: source.promised_amount === null ? "" : String(source.promised_amount),
    promisedDate: source.promised_date ?? "",
    followUpRequired: source.follow_up_required,
    suggestedFollowUpAt: toLocalDateTimeValue(source.suggested_follow_up_at),
  };
}

export function toLocalDateTimeValue(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
