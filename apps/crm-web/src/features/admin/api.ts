import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { AccessChangeInput, AdminAuditRow, AdminUserRow, CapabilityRow, InviteUserInput } from "./types";

export function useAdminDirectory(enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "users"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_user_directory")
        .select("*")
        .order("display_name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as AdminUserRow[];
    },
  });
}

export function useCapabilityMatrix(enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "capabilities"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_capability_matrix")
        .select("*")
        .order("display_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as CapabilityRow[];
    },
  });
}

export function useUserAuditHistory(userId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "audit", userId],
    enabled: Boolean(enabled && userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_user_audit_history")
        .select("*")
        .eq("target_user_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as AdminAuditRow[];
    },
  });
}

export async function updateUserAccess(input: AccessChangeInput) {
  const { data, error } = await supabase.rpc("admin_update_user_access", { request: input });
  if (error) throw error;
  return data as AdminUserRow;
}

export async function inviteUser(input: InviteUserInput) {
  const { data, error } = await supabase.functions.invoke("admin-invite-user", { body: input });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data as { user: AdminUserRow };
}

export function useRefreshAdmin() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["admin"] });
}
