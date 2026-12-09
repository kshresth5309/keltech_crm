import { McpServer } from "npm:@modelcontextprotocol/sdk@1.32.2/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.32.2/server/webStandardStreamableHttp.js";
import { z } from "npm:zod@4.4.3";

export type AgentIdentity = { subject: string; clientId: string };
type Options = {
  resource: string;
  issuer: string;
  scope: string;
  authorize: (token: string) => Promise<AgentIdentity | null>;
};
type ReadUnit = (
  identity: AgentIdentity,
  unitId: string,
) => Promise<Record<string, unknown> | null>;
const maxBody = 8_192;
const unitIdInput = z.string().max(24).transform((v) => v.trim().toUpperCase())
  .pipe(
    z.string().regex(
      /^K[1-5]-[0-9]{3,4}[A-Z]?$/,
      "Enter an exact CRM unit ID, such as K1-504.",
    ),
  );

export function createAgentHandler(options: Options, readUnit: ReadUnit) {
  const metadataUrl =
    `${options.resource}/.well-known/oauth-protected-resource`;
  const rootMetadataPath = `/.well-known/oauth-protected-resource${
    new URL(options.resource).pathname
  }`;
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const challenge =
    `Bearer resource_metadata="${metadataUrl}", scope="${options.scope}"`;

  return async (request: Request) => {
    if (
      request.headers.has("Origin") &&
      request.headers.get("Origin") !== new URL(options.resource).origin
    ) {
      return Response.json({ error: "Origin not allowed." }, {
        status: 403,
        headers,
      });
    }
    const path = new URL(request.url).pathname;
    if (
      request.method === "GET" &&
      (path === new URL(metadataUrl).pathname || path === rootMetadataPath ||
        path.endsWith("/crm-agent-read/.well-known/oauth-protected-resource"))
    ) {
      return Response.json({
        resource: options.resource,
        authorization_servers: [options.issuer],
        scopes_supported: [options.scope],
        bearer_methods_supported: ["header"],
      }, { headers });
    }
    if (request.method !== "POST") {
      return new Response(null, {
        status: 405,
        headers: { ...headers, Allow: "POST" },
      });
    }
    const bearer = /^Bearer ([a-zA-Z0-9._-]{1,4096})$/i.exec(
      request.headers.get("Authorization") ?? "",
    );
    const identity = bearer ? await options.authorize(bearer[1]) : null;
    if (!identity) {
      return Response.json({ error: "Authorized CRM connection required." }, {
        status: 401,
        headers: { ...headers, "WWW-Authenticate": challenge },
      });
    }
    const input = await readSingleMessage(request);
    if (!input) {
      return Response.json({
        error: "Expected a single JSON-RPC object under 8 KB.",
      }, { status: 400, headers });
    }

    const server = new McpServer({
      name: "keltech-crm-read",
      version: "0.1.0",
    });
    server.registerTool("get_unit_summary", {
      title: "Get Keltech CRM unit summary",
      description:
        "Read one exact unit's sales status, customer ledger balance, collection worklist pending amount, last receipt date, and separately labeled investor payable. A null field is unavailable, not zero. Use the CRM link for source context.",
      inputSchema: { unit_id: unitIdInput },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: { securitySchemes: [{ type: "oauth2", scopes: [options.scope] }] },
    }, async ({ unit_id }: { unit_id: string }) => {
      try {
        const result = await readUnit(identity, unit_id);
        if (!result) {
          return toolError(
            "Unit not found or not available to this CRM connection.",
          );
        }
        return {
          structuredContent: result,
          content: [{ type: "text", text: JSON.stringify(result) }],
        };
      } catch {
        return toolError(
          "CRM lookup unavailable. Try again, or open Keltech CRM.",
        );
      }
    });
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(request, {
        parsedBody: input,
      });
      const responseHeaders = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) {
        responseHeaders.set(key, value);
      }
      return new Response(response.body, {
        status: response.status,
        headers: responseHeaders,
      });
    } finally {
      await server.close();
    }
  };
}

function toolError(text: string) {
  return { isError: true, content: [{ type: "text" as const, text }] };
}

async function readSingleMessage(request: Request) {
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("Content-Type") ?? "",
    ) || !request.body
  ) return null;
  const reader = request.body.getReader();
  try {
    const buffer = new Uint8Array(maxBody);
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (bytes + value.byteLength > maxBody) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, bytes);
      bytes += value.byteLength;
    }
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        buffer.subarray(0, bytes),
      ),
    );
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
