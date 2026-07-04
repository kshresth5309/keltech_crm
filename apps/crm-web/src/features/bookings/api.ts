import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import {
  buildCancelOperationalBookingPayload,
  buildCreateOperationalBookingPayload,
  buildUpdateOperationalBookingPayload,
} from "./bookingWorkflowModel";
import type { BookingCancelDraft, BookingWorkflowDraft } from "./types";

export async function createOperationalBooking(draft: BookingWorkflowDraft) {
  const { data, error } = await supabase.rpc("create_operational_booking", {
    request: buildCreateOperationalBookingPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function updateOperationalBooking(draft: BookingWorkflowDraft) {
  const { data, error } = await supabase.rpc("update_operational_booking", {
    request: buildUpdateOperationalBookingPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function cancelOperationalBooking(draft: BookingCancelDraft) {
  const { data, error } = await supabase.rpc("cancel_operational_booking", {
    request: buildCancelOperationalBookingPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export function useRefreshBookingWorkflow() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["units"] }),
      queryClient.invalidateQueries({ queryKey: ["unit-detail"] }),
      queryClient.invalidateQueries({ queryKey: ["ledger"] }),
    ]);
}
