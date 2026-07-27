import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import {
  buildCancelOperationalReceiptPayload,
  buildCreateOperationalReceiptPayload,
  buildUpdateOperationalReceiptPayload,
} from "./receiptWorkflowModel";
import type { ReceiptCancelDraft, ReceiptWorkflowDraft } from "./types";

export async function createOperationalReceipt(draft: ReceiptWorkflowDraft) {
  const { data, error } = await supabase.rpc("create_operational_receipt", {
    request: buildCreateOperationalReceiptPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function updateOperationalReceipt(draft: ReceiptWorkflowDraft) {
  const { data, error } = await supabase.rpc("update_operational_receipt", {
    request: buildUpdateOperationalReceiptPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function cancelOperationalReceipt(draft: ReceiptCancelDraft) {
  const { data, error } = await supabase.rpc("cancel_operational_receipt", {
    request: buildCancelOperationalReceiptPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export function useRefreshReceiptWorkflow() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["units"] }),
      queryClient.invalidateQueries({ queryKey: ["unit-detail"] }),
      queryClient.invalidateQueries({ queryKey: ["ledger"] }),
      queryClient.invalidateQueries({ queryKey: ["collections"] }),
    ]);
}
