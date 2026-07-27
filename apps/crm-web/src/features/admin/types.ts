import type { AppRole } from "../../lib/roles";

export type AdminUserRow = {
  user_id: string;
  email: string | null;
  display_name: string | null;
  role: AppRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  last_access_action: string | null;
  last_access_changed_at: string | null;
  last_access_changed_by: string | null;
};

export type CapabilityRow = {
  role: AppRole;
  module_key: string;
  module_label: string;
  can_view: boolean;
  can_edit: boolean;
  can_approve: boolean;
  display_order: number;
};

export type AdminAuditRow = {
  id: string;
  target_user_id: string;
  actor_user_id: string;
  action: "invite" | "profile_update" | "role_change" | "activate" | "deactivate";
  reason: string;
  old_role: AppRole | null;
  new_role: AppRole | null;
  old_is_active: boolean | null;
  new_is_active: boolean | null;
  old_display_name: string | null;
  new_display_name: string | null;
  created_at: string;
};

export type AccessChangeInput = {
  target_user_id: string;
  display_name: string;
  role: AppRole;
  is_active: boolean;
  reason: string;
  confirmation: string;
};

export type InviteUserInput = {
  email: string;
  display_name: string;
  role: AppRole;
  is_active: boolean;
  reason: string;
  confirmation: string;
};
