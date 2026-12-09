import { assertEquals } from "jsr:@std/assert@1.0.19";
import { generateKeyPair, SignJWT } from "npm:jose@6.3.0";
import { createTokenVerifier } from "./auth.ts";

Deno.test("accepts only the approved issuer, audience, scope, client and signature", async () => {
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const other = await generateKeyPair("ES256");
  const expected = {
    issuer: "https://auth.example.test/",
    resource: "https://mcp.example.test/mcp",
    scope: "crm:read",
    clientIds: new Set(["kai"]),
  };
  const authorize = createTokenVerifier(expected, async () => publicKey);
  const token = (claims = {}, key = privateKey) =>
    new SignJWT({
      iss: expected.issuer,
      aud: expected.resource,
      sub: "owner",
      exp: Math.floor(Date.now() / 1000) + 120,
      scope: "crm:read",
      client_id: "kai",
      ...claims,
    }).setProtectedHeader({ alg: "ES256" }).sign(key);
  assertEquals(await authorize(await token()), {
    subject: "owner",
    clientId: "kai",
  });
  assertEquals(
    await authorize(await token({ client_id: undefined, azp: "kai" })),
    { subject: "owner", clientId: "kai" },
  );
  assertEquals(
    await authorize(
      await token({
        client_id: undefined,
        azp: "kai",
        aud: [expected.resource],
      }),
    ),
    { subject: "owner", clientId: "kai" },
  );
  for (
    const claims of [
      { aud: "authenticated" },
      { aud: [expected.resource, "authenticated"] },
      { iss: "https://wrong.test/" },
      { client_id: "other-agent" },
      { client_id: undefined, azp: "other-agent" },
      { client_id: "kai", azp: "other-agent" },
      { client_id: "other-agent", azp: "kai" },
      { client_id: null, azp: "kai" },
      { gty: "client-credentials" },
      { sub: "kai@clients" },
      { scope: "openid" },
      { exp: 1 },
      { sub: "" },
    ]
  ) {
    assertEquals(await authorize(await token(claims)), null);
  }
  assertEquals(await authorize(await token({}, other.privateKey)), null);
  assertEquals(
    await authorize(
      await token({
        aud: [expected.resource, "https://auth.example.test/userinfo"],
        scope: "openid crm:read",
      }),
    ),
    { subject: "owner", clientId: "kai" },
  );
  assertEquals(
    await authorize(
      await token({
        aud: [expected.resource, "https://elsewhere.example.test/userinfo"],
        scope: "openid crm:read",
      }),
    ),
    null,
  );
});
