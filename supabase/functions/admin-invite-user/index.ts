import { createClient } from "npm:@supabase/supabase-js@2.110.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type InviteRequest = {
  email?: string;
  display_name?: string;
  role?: string;
  is_active?: boolean;
  reason?: string;
  confirmation?: string;
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function namedKey(name: "SUPABASE_PUBLISHABLE_KEYS" | "SUPABASE_SECRET_KEYS") {
  const raw = Deno.env.get(name);
  if (!raw) throw new Error(`${name} is not configured.`);
  const keys = JSON.parse(raw) as Record<string, string>;
  const value = keys.default ?? Object.values(keys)[0];
  if (!value) throw new Error(`${name} does not contain a usable key.`);
  return value;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "Method not allowed." });

  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "A signed-in user token is required." });

  try {
    const url = Deno.env.get("SUPABASE_URL");
    if (!url) throw new Error("SUPABASE_URL is not configured.");
    const publishableKey = namedKey("SUPABASE_PUBLISHABLE_KEYS");
    const secretKey = namedKey("SUPABASE_SECRET_KEYS");
    const payload = (await request.json()) as InviteRequest;

    const callerClient = createClient(url, publishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { error: identityError } = await callerClient.auth.getUser(token);
    if (identityError) return json(401, { error: "The user session is invalid or expired." });

    const { error: validationError } = await callerClient.rpc("admin_validate_user_invitation", {
      request: payload,
    });
    if (validationError) return json(403, { error: validationError.message });

    const adminClient = createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const redirectTo = Deno.env.get("ADMIN_INVITE_REDIRECT_URL");
    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      payload.email!.trim().toLowerCase(),
      {
        data: { display_name: payload.display_name?.trim() || undefined },
        ...(redirectTo ? { redirectTo } : {}),
      },
    );
    if (inviteError || !inviteData.user) {
      return json(400, { error: inviteError?.message ?? "Supabase did not return the invited user." });
    }

    const { data: profile, error: registrationError } = await callerClient.rpc(
      "admin_register_invited_user",
      {
        request: {
          target_user_id: inviteData.user.id,
          role: payload.role,
          display_name: payload.display_name,
          is_active: payload.is_active ?? true,
          reason: payload.reason,
          confirmation: payload.confirmation,
        },
      },
    );
    if (registrationError) {
      // The auth trigger leaves the new profile inactive by default, so a partial
      // failure cannot grant CRM access. Keep the account for admin reconciliation.
      return json(409, {
        error: "The invitation was sent, but the inactive CRM profile needs admin review.",
        detail: registrationError.message,
        user_id: inviteData.user.id,
      });
    }

    return json(201, { user: profile });
  } catch (error) {
    return json(500, { error: error instanceof Error ? error.message : "Unexpected server error." });
  }
});
