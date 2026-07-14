-- Supporting indexes for Collection construction-trigger audit foreign keys.

create index if not exists collection_construction_trigger_dispositions_progress_version_idx
    on public.collection_construction_trigger_dispositions (construction_progress_version_id);

create index if not exists collection_construction_trigger_dispositions_created_by_idx
    on public.collection_construction_trigger_dispositions (created_by);

create index if not exists collection_construction_trigger_disposition_supersedes_idx
    on public.collection_construction_trigger_disposition_versions (supersedes_version_id)
    where supersedes_version_id is not null;
