import type { CollectionConstructionTriggerRow, CollectionWorklistRow } from "./types";

export function mergeConstructionTriggers(
  worklistRows: readonly CollectionWorklistRow[],
  triggers: readonly CollectionConstructionTriggerRow[],
) {
  const triggersByUnit = new Map<string, CollectionConstructionTriggerRow[]>();
  triggers.forEach((trigger) => {
    const unitTriggers = triggersByUnit.get(trigger.unit_id) ?? [];
    unitTriggers.push(trigger);
    triggersByUnit.set(trigger.unit_id, unitTriggers);
  });

  const merged = worklistRows.map((row) => addTriggerSummary(row, triggersByUnit.get(row.unit_id) ?? [], false));
  const existingUnitIds = new Set(worklistRows.map((row) => row.unit_id));

  triggersByUnit.forEach((unitTriggers, unitId) => {
    if (!existingUnitIds.has(unitId)) merged.push(buildTriggerOnlyRow(unitTriggers[0], unitTriggers));
  });

  return merged;
}

function addTriggerSummary(
  row: CollectionWorklistRow,
  triggers: readonly CollectionConstructionTriggerRow[],
  triggerOnly: boolean,
): CollectionWorklistRow {
  return {
    ...row,
    construction_trigger_count: triggers.length,
    construction_trigger_pending_count: triggers.filter((trigger) => trigger.disposition_status === "pending").length,
    construction_trigger_acknowledged_count: triggers.filter((trigger) => trigger.disposition_status === "acknowledged").length,
    construction_trigger_dismissed_count: triggers.filter((trigger) => trigger.disposition_status === "dismissed").length,
    construction_trigger_labels: Array.from(new Set(triggers.flatMap((trigger) => [trigger.milestone_label, trigger.payment_plan_milestone_raw].filter(Boolean) as string[]))),
    is_construction_trigger_only: triggerOnly,
  };
}

function buildTriggerOnlyRow(
  trigger: CollectionConstructionTriggerRow,
  unitTriggers: readonly CollectionConstructionTriggerRow[],
): CollectionWorklistRow {
  return addTriggerSummary(
    {
      unit_id: trigger.unit_id,
      tower: trigger.tower,
      floor_raw: trigger.floor_raw,
      current_status_raw: trigger.current_status_raw,
      status_bucket: trigger.status_bucket,
      funding_raw: trigger.funding_raw,
      funding_bucket: trigger.funding_bucket,
      customer_name_masked: trigger.customer_name_masked,
      customer_display_name: trigger.customer_display_name,
      customer_mobile_raw: trigger.customer_mobile_raw,
      customer_email_raw: trigger.customer_email_raw,
      customer_city: trigger.customer_city,
      demand_total: trigger.demand_total,
      receipt_debit_total: trigger.receipt_debit_total,
      receipt_credit_total: trigger.receipt_credit_total,
      latest_receipt_date: trigger.latest_receipt_date,
      ledger_balance_amount: trigger.ledger_balance_amount,
      financial_pending_amount: trigger.financial_pending_amount,
      payment_plan_due_total: trigger.payment_plan_due_total,
      payment_plan_row_count: trigger.payment_plan_row_count,
      open_issue_count: trigger.open_issue_count,
      collection_case_id: null,
      collection_version_id: null,
      collection_status: null,
      collection_stage: null,
      priority: null,
      owner_user_id: null,
      assigned_user_ids: [],
      assigned_user_names: [],
      promised_amount: null,
      promised_date: null,
      hot_reason: null,
      progress_note: null,
      last_contacted_at: null,
      latest_interaction_outcome: null,
      interaction_count: 0,
      next_follow_up_at: null,
      active_follow_up_count: 0,
      overdue_follow_up_count: 0,
      today_follow_up_count: 0,
      is_pending_collection: Number(trigger.financial_pending_amount ?? 0) > 0,
      is_hot: false,
      office_remark_count: 0,
      office_remarks: [],
      construction_trigger_count: 0,
      construction_trigger_pending_count: 0,
      construction_trigger_acknowledged_count: 0,
      construction_trigger_dismissed_count: 0,
      construction_trigger_labels: [],
      is_construction_trigger_only: true,
      source_file: trigger.source_file,
      source_sheet: trigger.source_sheet,
      source_row: trigger.source_row,
    },
    unitTriggers,
    true,
  );
}
