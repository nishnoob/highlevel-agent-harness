import { getLocationAccessToken } from "@/lib/crm/auth";
import { withSpan } from "@/lib/observability/with-span";

const API_BASE = "https://services.leadconnectorhq.com";
const USERS_API_VERSION = "2021-07-28";

export type LocationUser = {
  id: string;
  name: string;
  email: string | null;
};

export async function listLocationUsers(
  locationId: string,
): Promise<{ users: LocationUser[] } | { error: string }> {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error ?? "no access token" };

  const url = new URL(`${API_BASE}/users/`);
  url.searchParams.set("locationId", locationId);

  const result = await withSpan(
    "highlevel.users.list",
    { method: "GET", path: "/users/" },
    async () => {
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${t.token}`,
          Version: USERS_API_VERSION,
          Accept: "application/json",
        },
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return { ok: res.ok, status: res.status, body };
    },
    (_result, _durationMs) => ({
      http_status: _result.status,
    }),
  );

  if (!result.ok) {
    const msg = result.body.message ?? result.body.error;
    return {
      error:
        typeof msg === "string"
          ? msg
          : `list users failed (HTTP ${result.status})`,
    };
  }

  const raw = Array.isArray(result.body.users) ? result.body.users : [];
  const users: LocationUser[] = raw
    .map((item) => {
      const u = item as Record<string, unknown>;
      const id = typeof u.id === "string" ? u.id : null;
      if (!id) return null;
      const first = typeof u.firstName === "string" ? u.firstName : "";
      const last = typeof u.lastName === "string" ? u.lastName : "";
      const nameField = typeof u.name === "string" ? u.name : "";
      const name = nameField.trim() || [first, last].filter(Boolean).join(" ").trim() || id;
      return {
        id,
        name,
        email: typeof u.email === "string" ? u.email : null,
      };
    })
    .filter((u): u is LocationUser => u !== null);

  return { users };
}