# Supabase deployment source

This directory is the deployment source consumed by the Supabase GitHub integration.

- `migrations/` contains timestamped, production-aligned migrations.
- The legacy root `migrations/` directory is retained as the original development record.
- Migration versions in this directory match `supabase_migrations.schema_migrations` in the production project.
- Migration `20260709110151` consolidates the original Collection Workspace SQL. The next four files are intentional historical markers because those changes were applied to production as separate migration records.

Create every future database change with the pinned Supabase CLI:

```powershell
npx -y supabase@2.109.1 migration new descriptive_change_name
```

Commit the generated SQL with the application change. Do not edit the production schema directly in the Supabase Dashboard after Git deployment is enabled.
