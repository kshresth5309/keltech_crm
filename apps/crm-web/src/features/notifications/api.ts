import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { CrmNotificationRow } from "./types";

export function useCrmNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ["notifications", "construction-collection"],
    enabled,
    queryFn: async () => {
      const rows: CrmNotificationRow[] = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("crm_notification_inbox")
          .select("*")
          .order("became_eligible_at", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const page = (data ?? []) as CrmNotificationRow[];
        rows.push(...page);
        if (page.length < pageSize) return rows;
      }
    },
  });
}

export function useRefreshCrmNotifications() {
  const client = useQueryClient();
  return () => Promise.all([
    client.invalidateQueries({ queryKey: ["notifications"] }),
    client.invalidateQueries({ queryKey: ["collections"] }),
    client.invalidateQueries({ queryKey: ["management-dashboard"] }),
    client.invalidateQueries({ queryKey: ["unit-detail"] }),
  ]);
}

export async function saveCrmNotificationStatus(request: {
  notificationId: string;
  status: "pending" | "acknowledged" | "dismissed";
  note?: string;
}) {
  const { data, error } = await supabase.rpc("save_collection_construction_trigger_disposition", {
    request: {
      trigger_key: request.notificationId,
      disposition_status: request.status,
      disposition_note: request.note,
    },
  });
  if (error) throw error;
  return data as string;
}
