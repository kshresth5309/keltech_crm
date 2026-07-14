import type {
  CollectionCancellationDraft,
  CollectionCaseUpdateDraft,
  CollectionCompletionDraft,
  CollectionFollowUpDraft,
  CollectionInteractionDraft,
  CollectionValidationResult,
} from "./types";

export function createEmptyCaseUpdateDraft(unitId: string): CollectionCaseUpdateDraft {
  return {
    unitId,
    collectionStatus: "open",
    collectionStage: "not_started",
    priority: "normal",
    ownerUserId: "",
    promisedAmount: "",
    promisedDate: "",
    hotReason: "",
    progressNote: "",
  };
}

export function createEmptyInteractionDraft(unitId: string): CollectionInteractionDraft {
  return {
    unitId,
    contactedAt: "",
    channel: "phone",
    direction: "outbound",
    contactedPartyRaw: "",
    outcome: "connected",
    conversationNote: "",
    promisedAmount: "",
    promisedDate: "",
    followUpRequired: false,
    suggestedFollowUpAt: "",
  };
}

export function createEmptyFollowUpDraft(unitId: string): CollectionFollowUpDraft {
  return {
    unitId,
    dueAt: "",
    followUpType: "call",
    assignedTo: "",
    priority: "normal",
    reasonNote: "",
  };
}

export function validateCollectionCaseUpdateDraft(draft: CollectionCaseUpdateDraft): CollectionValidationResult {
  const errors: string[] = [];
  if (!draft.unitId.trim()) errors.push("Unit is required.");
  if (!draft.collectionStatus) errors.push("Collection status is required.");
  if (!draft.collectionStage) errors.push("Collection stage is required.");
  if (!draft.priority) errors.push("Priority is required.");
  return { valid: errors.length === 0, errors };
}

export function validateInteractionDraft(draft: CollectionInteractionDraft): CollectionValidationResult {
  const errors: string[] = [];
  if (!draft.unitId.trim()) errors.push("Unit is required.");
  if (!draft.contactedAt.trim()) errors.push("Contacted time is required.");
  if (!draft.channel) errors.push("Channel is required.");
  if (!draft.outcome) errors.push("Outcome is required.");
  if (!draft.conversationNote.trim()) errors.push("Conversation note is required.");
  return { valid: errors.length === 0, errors };
}

export function validateFollowUpDraft(draft: CollectionFollowUpDraft): CollectionValidationResult {
  const errors: string[] = [];
  if (!draft.unitId.trim()) errors.push("Unit is required.");
  if (!draft.dueAt.trim()) errors.push("Follow-up due time is required.");
  if (!draft.followUpType) errors.push("Follow-up type is required.");
  if (!draft.priority) errors.push("Priority is required.");
  return { valid: errors.length === 0, errors };
}

export function validateCompletionDraft(draft: CollectionCompletionDraft): CollectionValidationResult {
  const errors: string[] = [];
  if (!draft.followUpId.trim()) errors.push("Follow-up is required.");
  if (!draft.completionNote.trim()) errors.push("Completion note is required.");
  return { valid: errors.length === 0, errors };
}

export function validateCancellationDraft(draft: CollectionCancellationDraft): CollectionValidationResult {
  const errors: string[] = [];
  if (!draft.recordId.trim()) errors.push("Record is required.");
  if (!draft.cancellationNote.trim()) errors.push("Cancellation note is required.");
  return { valid: errors.length === 0, errors };
}

export function buildCollectionCaseUpdatePayload(draft: CollectionCaseUpdateDraft) {
  return {
    unit_id: draft.unitId.trim(),
    collection_status: draft.collectionStatus,
    collection_stage: draft.collectionStage,
    priority: draft.priority,
    owner_user_id: blankToNull(draft.ownerUserId),
    promised_amount: parseNullableNumber(draft.promisedAmount),
    promised_date: blankToNull(draft.promisedDate),
    hot_reason: blankToNull(draft.hotReason),
    progress_note: blankToNull(draft.progressNote),
    source_kind: "manual_collection",
    raw_values: {
      collectionStatus: draft.collectionStatus,
      collectionStage: draft.collectionStage,
      priority: draft.priority,
      ownerUserId: draft.ownerUserId,
      promisedAmount: draft.promisedAmount,
      promisedDate: draft.promisedDate,
      hotReason: draft.hotReason,
      progressNote: draft.progressNote,
    },
  };
}

export function buildCreateCollectionInteractionPayload(draft: CollectionInteractionDraft) {
  return buildInteractionPayload(draft);
}

export function buildUpdateCollectionInteractionPayload(draft: CollectionInteractionDraft) {
  return {
    interaction_id: draft.interactionId,
    ...buildInteractionPayload(draft),
  };
}

export function buildCancelCollectionInteractionPayload(draft: CollectionCancellationDraft) {
  return {
    interaction_id: draft.recordId,
    cancellation_note: draft.cancellationNote.trim(),
  };
}

export function buildCreateCollectionFollowUpPayload(draft: CollectionFollowUpDraft) {
  return buildFollowUpPayload(draft);
}

export function buildUpdateCollectionFollowUpPayload(draft: CollectionFollowUpDraft) {
  return {
    follow_up_id: draft.followUpId,
    ...buildFollowUpPayload(draft),
  };
}

export function buildCompleteCollectionFollowUpPayload(draft: CollectionCompletionDraft) {
  return {
    follow_up_id: draft.followUpId,
    completion_note: draft.completionNote.trim(),
  };
}

export function buildCancelCollectionFollowUpPayload(draft: CollectionCancellationDraft) {
  return {
    follow_up_id: draft.recordId,
    cancellation_note: draft.cancellationNote.trim(),
  };
}

function buildInteractionPayload(draft: CollectionInteractionDraft) {
  return {
    unit_id: draft.unitId.trim(),
    contacted_at: blankToNull(draft.contactedAt),
    channel: draft.channel,
    direction: draft.direction,
    contacted_party_raw: blankToNull(draft.contactedPartyRaw),
    outcome: draft.outcome,
    conversation_note: draft.conversationNote.trim(),
    promised_amount: parseNullableNumber(draft.promisedAmount),
    promised_date: blankToNull(draft.promisedDate),
    follow_up_required: draft.followUpRequired,
    suggested_follow_up_at: blankToNull(draft.suggestedFollowUpAt),
    raw_values: {
      contactedAt: draft.contactedAt,
      channel: draft.channel,
      direction: draft.direction,
      contactedPartyRaw: draft.contactedPartyRaw,
      outcome: draft.outcome,
      conversationNote: draft.conversationNote,
      promisedAmount: draft.promisedAmount,
      promisedDate: draft.promisedDate,
      followUpRequired: draft.followUpRequired,
      suggestedFollowUpAt: draft.suggestedFollowUpAt,
    },
  };
}

function buildFollowUpPayload(draft: CollectionFollowUpDraft) {
  return {
    unit_id: draft.unitId.trim(),
    due_at: blankToNull(draft.dueAt),
    follow_up_type: draft.followUpType,
    assigned_to: blankToNull(draft.assignedTo),
    priority: draft.priority,
    reason_note: blankToNull(draft.reasonNote),
    raw_values: {
      dueAt: draft.dueAt,
      followUpType: draft.followUpType,
      assignedTo: draft.assignedTo,
      priority: draft.priority,
      reasonNote: draft.reasonNote,
    },
  };
}

function blankToNull(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseNullableNumber(value: string) {
  const trimmed = value.replace(/,/g, "").trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}
