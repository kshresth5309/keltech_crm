-- Cover collection operational foreign keys flagged by Supabase advisors.
-- These indexes do not mutate imported raw data or operational records.

create index if not exists idx_collection_cases_created_by
    on public.collection_cases(created_by);

create index if not exists idx_collection_cases_updated_by
    on public.collection_cases(updated_by);

create index if not exists idx_collection_case_versions_created_by
    on public.collection_case_versions(created_by);

create index if not exists idx_collection_case_versions_updated_by
    on public.collection_case_versions(updated_by);

create index if not exists idx_collection_case_versions_supersedes
    on public.collection_case_versions(supersedes_version_id);

create index if not exists idx_collection_interactions_created_by
    on public.collection_interaction_entries(created_by);

create index if not exists idx_collection_interactions_updated_by
    on public.collection_interaction_entries(updated_by);

create index if not exists idx_collection_interactions_cancelled_by
    on public.collection_interaction_entries(cancelled_by);

create index if not exists idx_collection_interactions_supersedes
    on public.collection_interaction_entries(supersedes_interaction_id);

create index if not exists idx_collection_followups_created_by
    on public.collection_follow_up_entries(created_by);

create index if not exists idx_collection_followups_updated_by
    on public.collection_follow_up_entries(updated_by);

create index if not exists idx_collection_followups_completed_by
    on public.collection_follow_up_entries(completed_by);

create index if not exists idx_collection_followups_cancelled_by
    on public.collection_follow_up_entries(cancelled_by);

create index if not exists idx_collection_followups_supersedes
    on public.collection_follow_up_entries(supersedes_follow_up_id);
