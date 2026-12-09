import { createRemoteJWKSet } from "npm:jose@6.3.0";
import postgres from "npm:postgres@3.4.9";
import { createTokenVerifier } from "./auth.ts";
import { createAgentHandler } from "./handler.ts";

function required(name: string) {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

function httpsUrl(name: string) {
  const value = new URL(required(name));
  if (
    value.protocol !== "https:" || value.username || value.password ||
    value.search || value.hash
  ) {
    throw new Error(`Expected an HTTPS URL in ${name}`);
  }
  return value;
}

httpsUrl("CRM_AGENT_RESOURCE_URL");
const resource = required("CRM_AGENT_RESOURCE_URL");
const issuer = required("CRM_AGENT_OAUTH_ISSUER");
httpsUrl("CRM_AGENT_OAUTH_ISSUER");
const jwksUrl = httpsUrl("CRM_AGENT_OAUTH_JWKS_URL");
const crmUrl = httpsUrl("CRM_AGENT_WEB_URL");
const clientIds = new Set(
  required("CRM_AGENT_OAUTH_CLIENT_IDS").split(",").map((id) => id.trim())
    .filter(Boolean),
);
if (
  clientIds.size === 0 ||
  new URL(issuer).origin === new URL(required("SUPABASE_URL")).origin
) {
  throw new Error(
    "Configure approved OAuth clients and an issuer separate from CRM Auth.",
  );
}
const scope = "crm:read";
const jwks = createRemoteJWKSet(jwksUrl);
const sql = postgres(required("CRM_AGENT_DB_URL"), {
  max: 1,
  prepare: false,
  connect_timeout: 5,
  idle_timeout: 10,
  ssl: { rejectUnauthorized: true, ca: required("CRM_AGENT_DB_CA") },
});

Deno.serve(createAgentHandler({
  resource,
  issuer,
  scope,
  authorize: createTokenVerifier({ issuer, resource, scope, clientIds }, jwks),
}, async (identity, unitId) => {
  const result = await sql.begin("read only", async (tx) => {
    await tx`set local statement_timeout = '5s'`;
    const [row] = await tx<{ summary: Record<string, unknown> | null }[]>`
      select keltech_agent_api.unit_summary(${issuer}, ${identity.subject}, ${identity.clientId}, ${unitId}) as summary
    `;
    return row?.summary ?? null;
  });
  console.info(
    JSON.stringify({
      event: "crm_agent_unit_lookup",
      client_id: identity.clientId,
      result: result ? "found" : "not_available",
    }),
  );
  if (!result) return null;
  const link = new URL("/units", crmUrl);
  link.searchParams.set("unit", unitId);
  return {
    ...result,
    crm_url: link.href,
    checked_at: new Date().toISOString(),
  };
}));
