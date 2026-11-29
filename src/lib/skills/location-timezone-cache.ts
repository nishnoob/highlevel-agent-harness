import { getLocationTimezone } from "@/lib/crm/calendars";

const TTL_MS = 60 * 60 * 1000;

type CacheEntry = { timezone: string; expiresAt: number };

const cache = new Map<string, CacheEntry>();

export async function resolveLocationTimezone(locationId: string): Promise<string> {
  const hit = cache.get(locationId);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.timezone;
  }
  const result = await getLocationTimezone(locationId);
  const timezone = !("error" in result) ? result.timezone : "UTC";
  cache.set(locationId, { timezone, expiresAt: Date.now() + TTL_MS });
  return timezone;
}

export async function resolveSkillTimezone(
  settingsTimezone: string,
  locationId: string,
): Promise<string> {
  const trimmed = settingsTimezone.trim();
  if (trimmed.length > 0) return trimmed;
  return resolveLocationTimezone(locationId);
}