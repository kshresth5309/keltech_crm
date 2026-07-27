# Keltech CRM Working Agreement

These instructions apply to every Codex task and worktree in this repository.

## Branch and Handoff Rules

- Work on a dedicated `codex/*` feature branch and, when tasks run in parallel, a dedicated worktree.
- Never push, fast-forward, merge, or commit directly to `main` from a feature task.
- Keep commits scoped to the task. Do not overwrite unrelated local or worktree changes.
- A completed feature task must hand off its branch name, commit SHA, test results, preview URL if any, migration files, and known conflicts.
- Feature tasks may push their feature branch and create a pull request. They may not merge it.

## Production Freeze

Only the explicitly designated integration/release task may change production.

Feature tasks must not:

- run `netlify deploy --prod` or invoke a production Netlify deploy through an API, MCP tool, or dashboard;
- push or merge to `main`;
- run live SQL, `supabase db push`, migration apply tools, or otherwise change the production Supabase project;
- include production credentials in code, workflows, logs, or handoff notes.

Preview deployments are allowed from feature branches. Live database migrations are not.

## Release Owner Checklist

The release owner must:

1. Start from the latest `origin/main` in a clean integration worktree.
2. Reconcile all approved feature commits and inspect every conflict.
3. Run the Python/importer suite with the private source workbooks when available.
4. Run frontend tests, TypeScript validation, and a production build.
5. Create a pull request and confirm the required GitHub checks pass.
6. Merge the reviewed pull request to `main` without force-pushing.
7. Apply reviewed production migrations in filename order, if the release includes any not already applied.
8. Publish production only from the exact merged `main` commit.
9. Verify the production build SHA shown in the CRM matches the merged commit.

Use `scripts/check-production-release.ps1 -ApprovedSha <full-main-sha>` before any production publish.
