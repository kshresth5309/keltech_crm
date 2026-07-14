import { describe, expect, it } from "vitest";
import {
  buildCancelCollectionFollowUpPayload,
  buildCollectionCaseUpdatePayload,
  buildCompleteCollectionFollowUpPayload,
  buildCreateCollectionFollowUpPayload,
  buildCreateCollectionInteractionPayload,
  buildUpdateCollectionInteractionPayload,
  createEmptyFollowUpDraft,
  createEmptyInteractionDraft,
  validateCancellationDraft,
  validateCollectionCaseUpdateDraft,
  validateCompletionDraft,
  validateFollowUpDraft,
  validateInteractionDraft,
} from "./collectionWorkflowModel";

describe("collection workflow model", () => {
  it("rejects an empty interaction draft", () => {
    const result = validateInteractionDraft(createEmptyInteractionDraft("K1-1001"));

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Conversation note is required.");
    expect(result.errors).toContain("Contacted time is required.");
  });

  it("builds interaction payload with promise and raw values", () => {
    const draft = {
      ...createEmptyInteractionDraft("K1-1001"),
      contactedAt: "2026-07-06T10:30",
      channel: "phone" as const,
      direction: "outbound" as const,
      contactedPartyRaw: "Mr. Sharma",
      outcome: "promise_to_pay" as const,
      conversationNote: "Will pay this Friday",
      promisedAmount: "1,25,000",
      promisedDate: "2026-07-10",
      followUpRequired: true,
      suggestedFollowUpAt: "2026-07-10T11:00",
    };

    expect(validateInteractionDraft(draft).valid).toBe(true);
    expect(buildCreateCollectionInteractionPayload(draft)).toEqual({
      unit_id: "K1-1001",
      contacted_at: "2026-07-06T10:30",
      channel: "phone",
      direction: "outbound",
      contacted_party_raw: "Mr. Sharma",
      outcome: "promise_to_pay",
      conversation_note: "Will pay this Friday",
      promised_amount: 125000,
      promised_date: "2026-07-10",
      follow_up_required: true,
      suggested_follow_up_at: "2026-07-10T11:00",
      raw_values: {
        contactedAt: "2026-07-06T10:30",
        channel: "phone",
        direction: "outbound",
        contactedPartyRaw: "Mr. Sharma",
        outcome: "promise_to_pay",
        conversationNote: "Will pay this Friday",
        promisedAmount: "1,25,000",
        promisedDate: "2026-07-10",
        followUpRequired: true,
        suggestedFollowUpAt: "2026-07-10T11:00",
      },
    });
  });

  it("includes the interaction id when updating an interaction", () => {
    const payload = buildUpdateCollectionInteractionPayload({
      ...createEmptyInteractionDraft("K1-1001"),
      interactionId: "interaction-1",
      contactedAt: "2026-07-06T10:30",
      channel: "whatsapp",
      outcome: "connected",
      conversationNote: "Shared payment link",
    });

    expect(payload.interaction_id).toBe("interaction-1");
    expect(payload.unit_id).toBe("K1-1001");
  });

  it("rejects an empty follow-up draft", () => {
    const result = validateFollowUpDraft(createEmptyFollowUpDraft("K1-1001"));

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Follow-up due time is required.");
  });

  it("builds follow-up payload with assignment and priority", () => {
    const draft = {
      ...createEmptyFollowUpDraft("K1-1001"),
      dueAt: "2026-07-07T12:00",
      followUpType: "call" as const,
      assignedTo: "user-1",
      priority: "urgent" as const,
      reasonNote: "Promise date missed",
    };

    expect(validateFollowUpDraft(draft).valid).toBe(true);
    expect(buildCreateCollectionFollowUpPayload(draft)).toEqual({
      unit_id: "K1-1001",
      due_at: "2026-07-07T12:00",
      follow_up_type: "call",
      assigned_to: "user-1",
      priority: "urgent",
      reason_note: "Promise date missed",
      raw_values: {
        dueAt: "2026-07-07T12:00",
        followUpType: "call",
        assignedTo: "user-1",
        priority: "urgent",
        reasonNote: "Promise date missed",
      },
    });
  });

  it("trims optional case update fields", () => {
    const draft = {
      unitId: "K1-1001",
      collectionStatus: "promise_to_pay" as const,
      collectionStage: "promise_received" as const,
      priority: "high" as const,
      ownerUserId: " user-1 ",
      promisedAmount: " 50,000 ",
      promisedDate: "2026-07-09",
      hotReason: " Payment delayed ",
      progressNote: " Customer asked for two days ",
    };

    expect(validateCollectionCaseUpdateDraft(draft).valid).toBe(true);
    expect(buildCollectionCaseUpdatePayload(draft)).toMatchObject({
      unit_id: "K1-1001",
      collection_status: "promise_to_pay",
      collection_stage: "promise_received",
      priority: "high",
      owner_user_id: "user-1",
      promised_amount: 50000,
      promised_date: "2026-07-09",
      hot_reason: "Payment delayed",
      progress_note: "Customer asked for two days",
    });
  });

  it("requires notes for completion and cancellation", () => {
    expect(validateCompletionDraft({ followUpId: "f1", completionNote: " " }).valid).toBe(false);
    expect(validateCancellationDraft({ recordId: "f1", cancellationNote: "" }).valid).toBe(false);

    expect(
      buildCompleteCollectionFollowUpPayload({
        followUpId: "f1",
        completionNote: "Customer paid; accounts will enter receipt",
      }),
    ).toEqual({
      follow_up_id: "f1",
      completion_note: "Customer paid; accounts will enter receipt",
    });

    expect(
      buildCancelCollectionFollowUpPayload({
        recordId: "f1",
        cancellationNote: "Duplicate task",
      }),
    ).toEqual({
      follow_up_id: "f1",
      cancellation_note: "Duplicate task",
    });
  });
});
