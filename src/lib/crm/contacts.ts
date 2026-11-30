import { getLocationAccessToken } from "@/lib/crm/auth";
import { withSpan } from "@/lib/observability/with-span";

const API_BASE = "https://services.leadconnectorhq.com";
const CONTACTS_API_VERSION = "2021-07-28";
const CUSTOM_FIELDS_CACHE_TTL_MS = 10 * 60 * 1000;

type CustomFieldsCacheEntry = {
  expiresAt: number;
  fields: Array<{ id: string; name: string; fieldKey: string }>;
};

const customFieldsCache = new Map<string, CustomFieldsCacheEntry>();

export type ContactSnapshot = {
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
};

export type UpdateContactPatch = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  assignedTo?: string;
  customFields?: Array<{ id: string; fieldValue: string }>;
};

export const LANGFUSE_SESSION_URL_FIELD_KEY = "contact.langfuse_session_url";
export const LANGFUSE_SESSION_URL_FIELD_NAME = "Langfuse Session URL";

export async function findSessionUrlField(
  locationId: string,
): Promise<{ id: string } | { error: string } | { notFound: true }> {
  const result = await getLocationCustomFields(locationId);
  if ("error" in result) {
    return { error: result.error };
  }

  const byKey = result.fields.find((f) => f.fieldKey === LANGFUSE_SESSION_URL_FIELD_KEY);
  if (byKey) {
    return { id: byKey.id };
  }

  const nameLower = LANGFUSE_SESSION_URL_FIELD_NAME.toLowerCase();
  const byName = result.fields.find((f) => f.name.toLowerCase() === nameLower);
  if (byName) {
    return { id: byName.id };
  }

  return { notFound: true };
}

export async function getContact(
  locationId: string,
  contactId: string,
): Promise<{ contact: ContactSnapshot } | { error: string }> {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error ?? "no access token" };

  const res = await fetch(`${API_BASE}/contacts/${contactId}`, {
    headers: {
      Authorization: `Bearer ${t.token}`,
      Version: CONTACTS_API_VERSION,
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

export async function updateContact(
  locationId: string,
  contactId: string,
  patch: UpdateContactPatch,
): Promise<{ ok: true } | { error: string }> {
  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error ?? "no access token" };

  const result = await withSpan(
    "highlevel.contacts.update",
    { method: "PUT", path: `/contacts/${contactId}` },
    async () => {
    const res = await fetch(`${API_BASE}/contacts/${contactId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${t.token}`,
        Version: CONTACTS_API_VERSION,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(patch),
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
          : `update contact failed (HTTP ${result.status})`,
    };
  }
  return { ok: true };
}

export async function addContactTags(
  locationId: string,
  contactId: string,
  tags: string[],
): Promise<{ ok: true; tags: string[] } | { error: string }> {
  if (tags.length === 0) {
    return { ok: true, tags: [] };
  }

  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error ?? "no access token" };

  const result = await withSpan(
    "highlevel.contacts.add_tags",
    { method: "POST", path: `/contacts/${contactId}/tags` },
    async () => {
      const res = await fetch(`${API_BASE}/contacts/${contactId}/tags`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${t.token}`,
          Version: CONTACTS_API_VERSION,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tags }),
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
          : `add contact tags failed (HTTP ${result.status})`,
    };
  }

  const outTags = Array.isArray(result.body.tags)
    ? result.body.tags.filter((x): x is string => typeof x === "string")
    : tags;
  return { ok: true, tags: outTags };
}

export async function getLocationCustomFields(
  locationId: string,
): Promise<
  | { fields: Array<{ id: string; name: string; fieldKey: string }> }
  | { error: string }
> {
  const cached = customFieldsCache.get(locationId);
  if (cached && cached.expiresAt > Date.now()) {
    return { fields: cached.fields };
  }

  const t = await getLocationAccessToken(locationId);
  if ("error" in t) return { error: t.error ?? "no access token" };

  const result = await withSpan(
    "highlevel.locations.custom_fields",
    { method: "GET", path: `/locations/${locationId}/customFields` },
    async () => {
      const res = await fetch(`${API_BASE}/locations/${locationId}/customFields`, {
        headers: {
          Authorization: `Bearer ${t.token}`,
          Version: CONTACTS_API_VERSION,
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
          : `get custom fields failed (HTTP ${result.status})`,
    };
  }

  const raw =
    (Array.isArray(result.body.customFields) ? result.body.customFields : null) ??
    (Array.isArray(result.body.fields) ? result.body.fields : []);

  const fields = raw
    .map((item) => {
      const f = item as Record<string, unknown>;
      const id = typeof f.id === "string" ? f.id : null;
      if (!id) return null;
      return {
        id,
        name: typeof f.name === "string" ? f.name : id,
        fieldKey: typeof f.fieldKey === "string" ? f.fieldKey : id,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null);

  customFieldsCache.set(locationId, {
    expiresAt: Date.now() + CUSTOM_FIELDS_CACHE_TTL_MS,
    fields,
  });

  return { fields };
}