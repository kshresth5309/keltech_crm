import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { CollectionFollowUpNotificationRow, ConstructionNotificationRow, CrmNotificationRow, DocumentWorkflowNotificationRow } from "./types";

export function useCrmNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ["notifications", "crm-inbox"],
    enabled,
    queryFn: async () => {
      const [construction, followUps, documentReminders] = await Promise.all([
        fetchAllPages<ConstructionNotificationRow>("crm_notification_inbox", "became_eligible_at"),
        fetchAllPages<CollectionFollowUpNotificationRow>("collection_follow_up_notification_inbox", "due_at"),
        fetchAllPages<DocumentWorkflowNotificationRow>("document_workflow_notification_inbox", "due_at"),
      ]);
      return [...construction, ...followUps, ...documentReminders] as CrmNotificationRow[];
    },
  });
}

async function fetchAllPages<T>(view: string, orderColumn: string) {
  const rows: T[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from(view)
      .select("*")
      .order(orderColumn, { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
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
