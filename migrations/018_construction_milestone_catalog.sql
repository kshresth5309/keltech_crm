-- Admin/management catalog includes inactive milestone versions so they can be reviewed and reactivated.

create or replace view public.construction_milestone_catalog
with (security_invoker = true)
as
select
    m.id as milestone_id,
    m.code as milestone_code,
    mv.id as milestone_version_id,
    mv.version_no,
    mv.label as milestone_label,
    mv.description as milestone_description,
    mv.display_order,
    mv.is_active,
    mv.collection_relevant,
    mv.change_note,
    mv.created_at,
    mv.created_by
from public.construction_milestones m
join public.construction_milestone_versions mv
    on mv.milestone_id = m.id
   and mv.version_status = 'active'
where crm_private.has_app_role(array['admin', 'management']);

revoke all on table public.construction_milestone_catalog from public, anon, authenticated;
grant select on public.construction_milestone_catalog to authenticated;

comment on view public.construction_milestone_catalog is
    'Admin/management configuration view for active and inactive current construction milestone versions.';
