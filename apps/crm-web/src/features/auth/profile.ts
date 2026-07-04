import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { AppRole } from "../../lib/roles";

export type AppProfile = {
  user_id: string;
  email: string | null;
  display_name: string | null;
  role: AppRole;
  is_active: boolean;
};

export function useAppProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ["app-profile", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_profiles")
        .select("user_id,email,display_name,role,is_active")
        .eq("user_id", userId!)
        .maybeSingle();

      if (error) throw error;
      return data as AppProfile | null;
    },
  });
}
