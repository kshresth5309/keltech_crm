import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import { buildCreateOperationalBookingPayload } from "./bookingWorkflowModel";
import type { BookingWorkflowDraft } from "./types";

export async function createOperationalBooking(draft: BookingWorkflowDraft) {
  const { data, error } = await supabase.rpc("create_operational_booking", {
    request: buildCreateOperationalBookingPayload(draft),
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
