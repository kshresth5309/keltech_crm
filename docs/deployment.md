# Controlled Release and Deployment

GitHub `main` is the source of truth for the Keltech CRM application and database migration history. Feature tasks produce reviewed inputs; one designated release task owns integration and production publishing.

## Feature Task Flow

1. Work in a dedicated `codex/*` branch and worktree.
2. Run focused tests and the checks relevant to the changed module.
3. Push only the feature branch and create a pull request or hand it to the release owner.
4. Use a Netlify Deploy Preview when visual review is needed.
5. Report the branch, commit SHA, tests, preview URL, migrations, and known conflicts.

Feature tasks never merge to `main`, deploy production, or apply live Supabase migrations.

## Production Flow

1. Freeze production publishing in all active Keltech CRM tasks.
2. Create a clean integration branch from the latest `origin/main`.
3. Reconcile every approved feature commit and inspect conflict-prone shared files.
4. Run `python -m unittest discover -s tests` with the private workbooks available locally.
5. In `apps/crm-web`, run `pnpm test`, `pnpm run typecheck`, and `pnpm run build`.
6. Review the Netlify Deploy Preview and the pull-request diff.
7. Merge only after the required `database-contracts` and `web` checks pass.
8. Apply any reviewed, unapplied Supabase migrations in filename order.
9. Run `scripts/check-production-release.ps1 -ApprovedSha <full-main-sha>` from a clean, current `main` checkout.
10. Publish the exact merged commit and verify the sidebar build SHA and deployment context.

## Required Platform Settings

GitHub must protect `main` with a repository ruleset that requires pull requests, the `database-contracts` and `web` checks, resolved conversations, and a branch current with `main`. Force pushes, branch deletion, and administrator bypass should be disabled. Add a second trusted collaborator before requiring one approval, because authors cannot approve their own pull requests.

Netlify must be connected to `kshresth5309/keltech_crm`, use `main` as the production branch, enable Deploy Previews, disable branch deploys, and enforce Git-based deployments. That enforcement prevents CLI or API uploads from silently replacing a Git release.

Supabase production write access must be limited to the release path. Feature tasks should have read-only access. If the Supabase GitHub integration is enabled, its production branch is `main` and migrations run only after merge.

## Database Rules

- Create future migrations with the repository's pinned Supabase CLI workflow.
- Commit database changes under `supabase/migrations`.
- Never modify imported payment-plan source rows to represent operational progress.
- Do not make untracked production schema changes in the Supabase Dashboard.
- Review every production migration before merge and record whether it was already applied.

## Rollback

For a frontend regression, restore the previous Git-backed Netlify production deploy and then create a corrective pull request. Do not force-push `main`.

For a database regression, use a reviewed forward migration. Never delete migration history or rewrite a migration that has reached production.

## Configuration Outside Git

Auth redirect URLs, provider credentials, API keys, database passwords, Netlify tokens, and other secrets stay in their hosting dashboards. Never commit them or paste them into task handoffs.
