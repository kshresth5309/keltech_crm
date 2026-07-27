import { useEffect, useMemo, useState } from "react";
import { History, Search, ShieldCheck, UserPlus, Users } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import type { AppProfile } from "../auth/profile";
import { canManageUsers, roleLabel, type AppRole } from "../../lib/roles";
import { appRoles, capabilitiesForRole, simulatedNavigation, validateSensitiveAccessChange } from "./adminModel";
import { inviteUser, updateUserAccess, useAdminDirectory, useCapabilityMatrix, useRefreshAdmin, useUserAuditHistory } from "./api";
import type { AdminUserRow, InviteUserInput } from "./types";
import "./admin.css";

type ShellContext = { profile: AppProfile };
type Tab = "users" | "matrix" | "preview";

const emptyInvite: InviteUserInput = {
  email: "",
  display_name: "",
  role: "crm_staff",
  is_active: true,
  reason: "",
  confirmation: "",
};

export function AdminPage() {
  const { profile } = useOutletContext<ShellContext>();
  const allowed = canManageUsers(profile.role);
  const directory = useAdminDirectory(allowed);
  const matrix = useCapabilityMatrix(allowed);
  const refresh = useRefreshAdmin();
  const [tab, setTab] = useState<Tab>("users");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState(emptyInvite);
  const [simulatedRole, setSimulatedRole] = useState<AppRole>("crm_staff");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const users = directory.data ?? [];
  const selected = users.find((user) => user.user_id === selectedId) ?? null;
  const history = useUserAuditHistory(selectedId, allowed);
  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return users;
    return users.filter((user) => `${user.display_name ?? ""} ${user.email ?? ""} ${user.role}`.toLowerCase().includes(needle));
  }, [search, users]);

  useEffect(() => {
    if (selectedId && !users.some((user) => user.user_id === selectedId)) setSelectedId(null);
  }, [selectedId, users]);

  if (!allowed) {
    return <main className="workspace"><div className="loading-block">Admin access is required to manage users and permissions.</div></main>;
  }

  async function submitInvite(event: React.FormEvent) {
    event.preventDefault();
    const validation = validateSensitiveAccessChange({ email: invite.email, reason: invite.reason, confirmation: invite.confirmation });
    if (validation) { setError(validation); return; }
    setBusy(true); setError(null); setMessage(null);
    try {
      await inviteUser(invite);
      await refresh();
      setInvite(emptyInvite);
      setInviteOpen(false);
      setMessage(`Invitation sent to ${invite.email}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to invite the user.");
    } finally { setBusy(false); }
  }

  return (
    <main className="workspace admin-page">
      <header className="topbar admin-topbar">
        <div className="page-heading admin-heading">
          <div><h1>Users & Roles</h1><p>Admin-only directory, access controls, capability reference, and audit history.</p></div>
          <button type="button" className="primary-button" onClick={() => setInviteOpen((open) => !open)}><UserPlus size={16} /> Invite user</button>
        </div>
      </header>

      <section className="admin-content">
        <div className="admin-security-note"><ShieldCheck size={18} /><div><strong>Database authorization remains authoritative.</strong><span>Preview changes only this screen. It never changes your session, JWT, profile, or RLS evaluation.</span></div></div>
        <div className="admin-tabs" role="tablist" aria-label="Admin sections">
          {(["users", "matrix", "preview"] as Tab[]).map((value) => <button key={value} type="button" className={tab === value ? "active" : ""} onClick={() => setTab(value)}>{value === "users" ? "User directory" : value === "matrix" ? "Capability matrix" : "Role preview"}</button>)}
        </div>
        {error ? <div className="form-error">{error}</div> : null}
        {message ? <div className="admin-success">{message}</div> : null}

        {inviteOpen ? <form className="admin-invite card-panel" onSubmit={submitInvite}>
          <div><h2>Invite a CRM user</h2><p>The invitation is created by a private Edge Function. No privileged key enters the browser bundle.</p></div>
          <label><span>Email</span><input type="email" required value={invite.email} onChange={(event) => setInvite({ ...invite, email: event.target.value })} /></label>
          <label><span>Display name</span><input required value={invite.display_name} onChange={(event) => setInvite({ ...invite, display_name: event.target.value })} /></label>
          <RoleSelect value={invite.role} onChange={(role) => setInvite({ ...invite, role })} />
          <label className="admin-check"><input type="checkbox" checked={invite.is_active} onChange={(event) => setInvite({ ...invite, is_active: event.target.checked })} /><span>Activate CRM access when the invitation is accepted</span></label>
          <label><span>Reason (minimum 10 characters)</span><textarea required minLength={10} value={invite.reason} onChange={(event) => setInvite({ ...invite, reason: event.target.value })} /></label>
          <label><span>Type {invite.email || "the email"} to confirm</span><input required value={invite.confirmation} onChange={(event) => setInvite({ ...invite, confirmation: event.target.value })} /></label>
          <div className="admin-form-actions"><button type="button" className="secondary-button" onClick={() => setInviteOpen(false)}>Cancel</button><button type="submit" className="primary-button" disabled={busy}>{busy ? "Sending" : "Send invitation"}</button></div>
        </form> : null}

        {tab === "users" ? <section className="admin-users-layout">
          <div className="admin-directory card-panel">
            <div className="admin-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email, or role" /></div>
            {directory.isLoading ? <div className="loading-block">Loading users</div> : directory.error ? <div className="form-error">{directory.error.message}</div> : <div className="admin-user-list">{filteredUsers.map((user) => <button type="button" key={user.user_id} className={selectedId === user.user_id ? "active" : ""} onClick={() => setSelectedId(user.user_id)}><span className="admin-user-avatar"><Users size={16} /></span><span><strong>{user.display_name || user.email || "Unnamed user"}</strong><small>{user.email || "No email"} · {roleLabel(user.role)}</small></span><span className={`admin-access-state ${user.is_active ? "active" : "inactive"}`}>{user.is_active ? "Active" : "Inactive"}</span></button>)}</div>}
          </div>
          <div className="admin-user-detail card-panel">
            {selected ? <UserAccessEditor key={selected.user_id} user={selected} busy={busy} setBusy={setBusy} setError={setError} setMessage={setMessage} onSaved={refresh} history={history.data ?? []} /> : <div className="admin-empty"><Users size={24} /><p>Select a user to manage access and review history.</p></div>}
          </div>
        </section> : null}

        {tab === "matrix" ? <CapabilityMatrix rows={matrix.data ?? []} loading={matrix.isLoading} /> : null}
        {tab === "preview" ? <RolePreview role={simulatedRole} onRoleChange={setSimulatedRole} rows={matrix.data ?? []} /> : null}
      </section>
    </main>
  );
}

function UserAccessEditor({ user, busy, setBusy, setError, setMessage, onSaved, history }: {
  user: AdminUserRow;
  busy: boolean;
  setBusy: (value: boolean) => void;
  setError: (value: string | null) => void;
  setMessage: (value: string | null) => void;
  onSaved: () => Promise<unknown>;
  history: Array<{ id: string; action: string; reason: string; created_at: string; old_role: AppRole | null; new_role: AppRole | null; old_is_active: boolean | null; new_is_active: boolean | null }>;
}) {
  const [displayName, setDisplayName] = useState(user.display_name ?? "");
  const [role, setRole] = useState(user.role);
  const [active, setActive] = useState(user.is_active);
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const sensitive = role !== user.role || active !== user.is_active;
    if (sensitive) {
      const validation = validateSensitiveAccessChange({ email: user.email ?? "", reason, confirmation });
      if (validation) { setError(validation); return; }
    } else if (reason.trim().length < 10) { setError("Enter a reason of at least 10 characters."); return; }
    setBusy(true); setError(null); setMessage(null);
    try {
      await updateUserAccess({ target_user_id: user.user_id, display_name: displayName, role, is_active: active, reason, confirmation });
      await onSaved();
      setReason(""); setConfirmation(""); setMessage(`Access updated for ${user.email}.`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to update access."); }
    finally { setBusy(false); }
  }

  return <>
    <form className="admin-access-form" onSubmit={save}>
      <div><h2>{user.display_name || user.email}</h2><p>{user.email} · created {formatDate(user.created_at)}</p></div>
      <label><span>Display name</span><input required value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
      <RoleSelect value={role} onChange={setRole} />
      <label className="admin-check"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /><span>Active CRM access</span></label>
      <label><span>Reason (minimum 10 characters)</span><textarea required minLength={10} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <label><span>Type {user.email} to confirm role or activation changes</span><input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
      <p className="admin-final-admin-note">The database rejects any change that would remove or disable the final active admin.</p>
      <button type="submit" className="primary-button" disabled={busy}>{busy ? "Saving" : "Confirm access change"}</button>
    </form>
    <section className="admin-history"><h3><History size={16} /> Access audit history</h3>{history.length ? history.map((entry) => <article key={entry.id}><div><strong>{entry.action.replace(/_/g, " ")}</strong><time>{formatDate(entry.created_at)}</time></div><p>{entry.reason}</p>{entry.old_role !== entry.new_role ? <small>{entry.old_role ?? "None"} → {entry.new_role ?? "None"}</small> : null}{entry.old_is_active !== entry.new_is_active ? <small>{entry.old_is_active ? "Active" : "Inactive"} → {entry.new_is_active ? "Active" : "Inactive"}</small> : null}</article>) : <p className="muted">No access changes recorded yet.</p>}</section>
  </>;
}

function RoleSelect({ value, onChange }: { value: AppRole; onChange: (role: AppRole) => void }) {
  return <label><span>Role</span><select value={value} onChange={(event) => onChange(event.target.value as AppRole)}>{appRoles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}</select></label>;
}

function CapabilityMatrix({ rows, loading }: { rows: ReturnType<typeof capabilitiesForRole>; loading: boolean }) {
  if (loading) return <div className="loading-block">Loading capability matrix</div>;
  const modules = Array.from(new Map(rows.map((row) => [row.module_key, row])).values()).sort((a, b) => a.display_order - b.display_order);
  return <div className="table-shell admin-matrix"><table><thead><tr><th>Module</th>{appRoles.map((role) => <th key={role}>{roleLabel(role)}</th>)}</tr></thead><tbody>{modules.map((module) => <tr key={module.module_key}><td><strong>{module.module_label}</strong></td>{appRoles.map((role) => { const capability = rows.find((row) => row.role === role && row.module_key === module.module_key); return <td key={role}><PermissionFlags capability={capability} /></td>; })}</tr>)}</tbody></table></div>;
}

function PermissionFlags({ capability }: { capability: ReturnType<typeof capabilitiesForRole>[number] | undefined }) {
  if (!capability?.can_view) return <span className="admin-none">None</span>;
  return <span className="admin-flags"><b>View</b>{capability.can_edit ? <b>Edit</b> : null}{capability.can_approve ? <b>Approve</b> : null}</span>;
}

function RolePreview({ role, onRoleChange, rows }: { role: AppRole; onRoleChange: (role: AppRole) => void; rows: ReturnType<typeof capabilitiesForRole> }) {
  const capabilities = capabilitiesForRole(rows, role);
  const navigation = simulatedNavigation(rows, role);
  return <section className="admin-preview card-panel"><div><h2>Preview {roleLabel(role)}</h2><p>This is a presentation-only simulation. Queries still run as your real admin identity and RLS is unchanged.</p></div><RoleSelect value={role} onChange={onRoleChange} /><div className="admin-preview-grid"><div><h3>Visible navigation</h3>{navigation.length ? <ul>{navigation.map((item) => <li key={item}>{item}</li>)}</ul> : <p>No modules visible.</p>}</div><div><h3>Capabilities</h3>{capabilities.map((capability) => <div className="admin-preview-row" key={capability.module_key}><span>{capability.module_label}</span><PermissionFlags capability={capability} /></div>)}</div></div></section>;
}

function formatDate(value: string) { return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
