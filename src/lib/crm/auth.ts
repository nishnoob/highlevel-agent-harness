import { log } from "@/lib/logger";
import {
  deleteOAuthTokensByKind,
  getFirstCompanyTokens,
  getOAuthTokens,
  upsertOAuthTokens,
  type OAuthTokenKind,
} from "@/lib/db/oauth";

const API_BASE = "https://services.leadconnectorhq.com";

function tokenIsFresh(expiresAt: Date): boolean {
  return expiresAt.getTime() > Date.now();
}

async function refreshStoredToken(kind: OAuthTokenKind, entityId: string, refreshToken: string) {
  const res = await fetch(`${API_BASE}/oauth/token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.HIGHLEVEL_CLIENT_ID ?? "",
      client_secret: process.env.HIGHLEVEL_CLIENT_SECRET ?? "",
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      user_type: kind,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== "string" || typeof data.refresh_token !== "string") {
    return {
      error: `token refresh failed (HTTP ${res.status}): ${String(data.error ?? data.message ?? "unexpected response")}`,
    };
  }

  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 86_400;
  const tokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + expiresIn * 1000),
  };
  await upsertOAuthTokens(kind, entityId, tokens);
  log.info("oauth", "refreshed token", { kind, entityId });
  return { token: tokens.accessToken };
}

async function accessTokenForKind(kind: OAuthTokenKind, entityId: string) {
  const stored = await getOAuthTokens(kind, entityId);
  if (!stored) return { error: `no OAuth token for ${kind} ${entityId}` };

  if (tokenIsFresh(stored.expiresAt)) {
    return { token: stored.accessToken };
  }

  return refreshStoredToken(kind, entityId, stored.refreshToken);
}

// Returns a Location token, refreshing stored tokens or exchanging from agency when needed.
export async function getLocationAccessToken(locationId: string) {
  const location = await accessTokenForKind("Location", locationId);
  if ("token" in location && location.token) {
    return { token: location.token };
  }

  const companyRow = await getFirstCompanyTokens();
  if (!companyRow) {
    return {
      error: `no valid OAuth token for location ${locationId} - install the app first`,
    };
  }

  let companyAccess = companyRow.tokens.accessToken;
  if (!tokenIsFresh(companyRow.tokens.expiresAt)) {
    const refreshed = await refreshStoredToken("Company", companyRow.companyId, companyRow.tokens.refreshToken);
    if ("error" in refreshed) {
      return { error: refreshed.error };
    }
    companyAccess = refreshed.token;
  }

  const res = await fetch(`${API_BASE}/oauth/locationToken`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${companyAccess}`,
      Version: "2021-07-28",
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ companyId: companyRow.companyId, locationId }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== "string") {
    return {
      error: `location token exchange failed (HTTP ${res.status}): ${String(data.message ?? data.error ?? "no access_token")}`,
    };
  }

  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 86_400;
  await upsertOAuthTokens("Location", locationId, {
    accessToken: data.access_token,
    refreshToken: (typeof data.refresh_token === "string" ? data.refresh_token : companyRow.tokens.refreshToken) as string,
    expiresAt: new Date(Date.now() + expiresIn * 1000),
  });
  log.info("oauth", "obtained location token from agency token", {
    locationId,
    companyId: companyRow.companyId,
  });
  return { token: data.access_token };
}

export async function persistOAuthExchange(result: {
  kind: OAuthTokenKind;
  id: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}) {
  await upsertOAuthTokens(result.kind, result.id, {
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    expiresAt: new Date(Date.now() + result.expiresIn * 1000),
  });

  // Location tokens exchanged from the previous agency token keep the old scopes until they expire.
  if (result.kind === "Company") {
    await deleteOAuthTokensByKind("Location");
    log.info("oauth", "cleared cached location tokens after agency install");
  }
}