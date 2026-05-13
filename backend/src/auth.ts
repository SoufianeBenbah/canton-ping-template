type CachedToken = {
  accessToken: string;
  expiresAt: number;
};

let cached: CachedToken | null = null;

const REFRESH_LEEWAY_MS = 30_000;

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Returns a bearer token for the Canton JSON Ledger API.
 *
 * Mode is selected by env vars (checked in order):
 *
 *   1. LEDGER_API_TOKEN  — use the value as-is. Use this with a Daml sandbox
 *                          or any participant running with `unsafe` JWT auth.
 *   2. AUTH0_*           — mint an M2M token via Auth0 client_credentials.
 *                          Required vars: AUTH0_DOMAIN, AUTH0_CLIENT_ID,
 *                          AUTH0_CLIENT_SECRET, AUTH0_AUDIENCE.
 */
export async function getLedgerApiToken(): Promise<string> {
  // Static-token mode (local dev / sandbox).
  const staticToken = process.env.LEDGER_API_TOKEN;
  if (staticToken) return staticToken;

  // Auth0 M2M mode.
  const now = Date.now();
  if (cached && cached.expiresAt - REFRESH_LEEWAY_MS > now) {
    return cached.accessToken;
  }

  const domain = env("AUTH0_DOMAIN");
  const clientId = env("AUTH0_CLIENT_ID");
  const clientSecret = env("AUTH0_CLIENT_SECRET");
  const audience = env("AUTH0_AUDIENCE");

  const response = await fetch(`https://${domain}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
      audience,
      scope: "daml_ledger_api",
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Auth0 token request failed: ${response.status} ${body}`);
  }

  const payload = (await response.json()) as {
    access_token: string;
    expires_in: number;
    token_type: string;
  };

  cached = {
    accessToken: payload.access_token,
    expiresAt: now + payload.expires_in * 1000,
  };

  return cached.accessToken;
}
