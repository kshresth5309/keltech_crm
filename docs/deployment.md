# Git-based deployment

GitHub is the source of truth for the Keltech CRM application and database schema.

## Production flow

1. Create application and migration changes on a feature branch.
2. Run the frontend and migration-contract tests.
3. Merge the reviewed change into `main`.
4. Netlify builds `apps/crm-web` and publishes the CRM automatically.
5. The Supabase GitHub integration applies new files from `supabase/migrations` to the linked production project.

The Supabase and Netlify GitHub integrations work on their free plans. Supabase preview branches are intentionally disabled because they require the Pro plan.

## Database rules

- Create future migrations with `npx -y supabase@2.109.1 migration new descriptive_change_name`.
- Commit database changes under `supabase/migrations`.
- Never modify imported payment-plan source rows to represent operational progress.
- Do not make production schema changes directly in the Supabase Dashboard after Git deployment is enabled.
- Review every production migration before merging because a merge to `main` can change the live database.

## Configuration outside Git

Auth redirect URLs, email provider credentials, API keys, database passwords, and other secrets remain in the hosting dashboards. Never commit them to the repository.
