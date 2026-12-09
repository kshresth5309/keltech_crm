import { jwtVerify, type JWTVerifyGetKey } from "npm:jose@6.3.0";

export function createTokenVerifier(options: {
  issuer: string;
  resource: string;
  scope: string;
  clientIds: ReadonlySet<string>;
}, keys: JWTVerifyGetKey) {
  return async (token: string) => {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer: options.issuer,
        audience: options.resource,
        requiredClaims: ["exp", "sub"],
        algorithms: ["RS256", "ES256"],
      });
      const clientId = payload.client_id;
      // Reject multi-audience tokens, including tokens usable by the CRM web app.
      if (
        payload.aud !== options.resource || typeof clientId !== "string" ||
        !options.clientIds.has(clientId) ||
        typeof payload.scope !== "string" ||
        !payload.scope.split(/\s+/).includes(options.scope) ||
        !payload.sub
      ) return null;
      return { subject: payload.sub, clientId };
    } catch {
      return null;
    }
  };
}
