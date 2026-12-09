import { assertEquals } from "jsr:@std/assert@1.0.19";
import { createAgentHandler } from "./handler.ts";

const resource = "https://mcp.example.test/functions/v1/crm-agent-read";
const options = {
  resource,
  issuer: "https://auth.example.test/",
  scope: "crm:read",
  async authorize(token: string) {
    return token === "valid" ? { subject: "test-user", clientId: "kai" } : null;
  },
};

function request(body: unknown, auth = "valid") {
  return new Request(resource, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${auth}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(body),
  });
}

const call = (unitId: string) => ({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "get_unit_summary", arguments: { unit_id: unitId } },
});

Deno.test("lists one read-only tool and looks up the exact normalized flat", async () => {
  let lookedUp = "";
  const handler = createAgentHandler(options, async (identity, unit) => {
    assertEquals(identity.clientId, "kai");
    lookedUp = unit;
    return {
      unit_id: unit,
      customer_balance_inr: 0,
      collection_pending_inr: null,
      investor_payable_inr: 250.25,
    };
  });
  const listing = await handler(
    request({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  );
  const tools = (await listing.json()).result.tools;
  assertEquals(tools.map((tool: { name: string }) => tool.name), [
    "get_unit_summary",
  ]);
  assertEquals(tools[0].annotations.readOnlyHint, true);
  const result = await handler(request(call(" k2-001 ")));
  assertEquals(lookedUp, "K2-001");
  assertEquals((await result.json()).result.structuredContent, {
    unit_id: "K2-001",
    customer_balance_inr: 0,
    collection_pending_inr: null,
    investor_payable_inr: 250.25,
  });
});

Deno.test("invalid OAuth and external browser origins never reach the data source", async () => {
  const handler = createAgentHandler(options, () => {
    throw new Error("Unexpected read");
  });
  const rejected = await handler(request(call("K1-504"), "expired"));
  assertEquals(rejected.status, 401);
  assertEquals(rejected.headers.get("Cache-Control"), "no-store");
  const crossOrigin = request(call("K1-504"));
  crossOrigin.headers.set("Origin", "https://unapproved.example");
  assertEquals((await handler(crossOrigin)).status, 403);
  const discovery = await handler(
    new Request(`${resource}/.well-known/oauth-protected-resource`),
  );
  assertEquals((await discovery.json()).resource, resource);
});

Deno.test("rejects wildcard, non-single calls, and returns no data for unapproved lookups", async () => {
  let calls = 0;
  const handler = createAgentHandler(options, async () => {
    calls++;
    return null;
  });
  const invalid = await handler(request(call("K1-*")));
  assertEquals((await invalid.json()).result.isError, true);
  assertEquals(
    (await handler(request([call("K1-504"), call("K1-505")]))).status,
    400,
  );
  assertEquals(calls, 0);
  const unavailable = await handler(request(call("K1-504")));
  assertEquals((await unavailable.json()).result.isError, true);
  assertEquals(calls, 1);
});
