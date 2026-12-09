# Keltech CRM read-only agent connector

The MCP server is the reusable backend for a private ChatGPT plugin and a
Perisclaw custom app. It does not modify the CRM UI or require either agent to
sign in to the CRM website. In v1, it exposes only `get_unit_summary` for an
exact unit ID. It opens no documents and has no write, list or export tools.

| Response field | CRM source |
| --- | --- |
| Status and sub-status | Units effective record |
| Customer balance | Units balance, including zero or a negative balance |
| Collection pending | Collections worklist pending metric, not a fresh due-date calculation |
| Last recorded receipt date | Ledger summary, including operational receipts |
| Investor status, name and payable | Investor / Payable section, independent of customer balances |

Null means not available or not recorded. Read the values; do not derive an
overdue amount from the payment plan. The response links to the flat in CRM.

## Private pilot setup

Use a test Supabase project with synthetic units before setting up live access.
Apply the reviewed migration `20261209123400_read_only_agent_access.sql`.

1. Choose an established OAuth issuer **separate from the CRM's Supabase
   sign-in issuer**. Configure authorization code with PKCE S256 and an
   access-token JWT signed with ES256 or RS256. The token must contain
   the exact MCP audience (and optionally the issuer's own UserInfo audience
   for an OpenID Connect request), a stable subject and `client_id` (or Auth0's
   `azp`), `exp`,
   and a space-separated `scope` containing `crm:read`. Do not use a
   broker that gives plugins a CRM browser session token.
2. Register distinct clients for Kai and, later, Perisclaw. Use the callback
   supplied by each platform. The owner must sign in and consent separately.
   Add one server-side row per approved connection to
   `crm_private.agent_read_access` with its issuer, subject, client ID and CRM
   user ID. The pilot accepts active CRM Admin or Management profiles only.
3. Provision a password-protected, dedicated database login which inherits
   `keltech_agent_reader` and no other group. Never use a Postgres admin user
   or Supabase service key. Verify the actual login cannot select raw CRM
   tables, execute admin RPCs, or write business records. Use a verified TLS
   CA and a database host reachable from the deployed runtime.
4. Set the Edge Function's secrets and configuration:
   `CRM_AGENT_RESOURCE_URL` (canonical HTTPS function URL without a trailing
   slash), `CRM_AGENT_OAUTH_ISSUER`, `CRM_AGENT_OAUTH_JWKS_URL`,
   `CRM_AGENT_OAUTH_CLIENT_IDS` (comma-separated registered IDs),
   `CRM_AGENT_WEB_URL`, `CRM_AGENT_DB_URL` (dedicated login) and
   `CRM_AGENT_DB_CA` (PEM). Do not add secrets to Git or the plugin.
5. In ChatGPT's Plugins UI, add the staging MCP server using OAuth, confirm
   the discovered tool is read-only, then ask **Kai**, the personal Dot, to
   look up a seeded unit. Check the figures against the test CRM and verify
   disconnection, lost CRM role and revocation. This is an account-specific
   acceptance test; a working MCP endpoint alone does not prove Dot access.
6. In Perisclaw, add the connector as a custom MCP app only after confirming
   the OAuth flow and WhatsApp self-chat restriction. Otherwise leave the
   Perisclaw financial tool inactive. Don't share either client's credentials.

Set the corresponding grant's `revoked_at` to disable future lookups even
with an unexpired access token. Runtime logs record client and outcome, not
the bearer token, unit ID or financial data. OAuth and provider-side chat
retention are separate from CRM revocation.

## Local checks

```sh
deno check --frozen --lock=supabase/functions/crm-agent-read/deno.lock supabase/functions/crm-agent-read/index.ts
deno test --frozen --lock=supabase/functions/crm-agent-read/deno.lock supabase/functions/crm-agent-read/
```

Run `supabase/tests/read_only_agent_access_test.sql` on a disposable database
with migrations applied. It wraps synthetic data and the checks in a rollback.
Production changes belong to a separate approved release.

## Expansion

Keep the same private plugin and add separate, bounded tools for customer
details, payment plans, demands, receipts and collection notes. Define each
tool's fields and role checks independently. No write tools are planned in
this version. Public directory publication is not required to pilot privately.
