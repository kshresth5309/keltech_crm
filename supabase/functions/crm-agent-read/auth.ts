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
      // Auth0's default token profile uses azp; RFC 9068 uses client_id.
      const clientId = payload.client_id === undefined
        ? payload.azp
        : payload.client_id;
      const resourceOnly = payload.aud === options.resource ||
        (Array.isArray(payload.aud) && payload.aud.length === 1 &&
          payload.aud[0] === options.resource);
      if (
        !resourceOnly || typeof clientId !== "string" ||
        (payload.azp !== undefined && payload.azp !== clientId) ||
        !options.clientIds.has(clientId) ||
        typeof payload.scope !== "string" ||
        !payload.scope.split(/\s+/).includes(options.scope) ||
        !payload.sub || payload.gty === "client-credentials" ||
        payload.sub.endsWith("@clients")
      ) return null;
      return { subject: payload.sub, clientId };
    } catch {
      return null;
    }
  };
}
