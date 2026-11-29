import { getLocationAccessToken } from "@/lib/crm/auth";

const API_BASE = "https://services.leadconnectorhq.com";

export type ContactSnapshot = {
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
};

export async function getContact(
  locationId: string,
  contactId: string,
): Promise<{ contact: ContactSnapshot } | { error: string }> {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error ?? "no access token" };

  const res = await fetch(`${API_BASE}/contacts/${contactId}`, {
    headers: {
      Authorization: `Bearer ${t.token}`,
      Version: "2021-07-28",
      Accept: "application/json",
    },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return { error: `get contact failed (HTTP ${res.status})` };
  }

  const c = (body.contact ?? body) as Record<string, unknown>;
  const first = typeof c.firstName === "string" ? c.firstName : "";
  const last = typeof c.lastName === "string" ? c.lastName : "";
  const name = [first, last].filter(Boolean).join(" ").trim() || null;

  return {
    contact: {
      contactName: name,
      contactEmail: typeof c.email === "string" ? c.email : null,
      contactPhone: typeof c.phone === "string" ? c.phone : null,
    },
  };
}