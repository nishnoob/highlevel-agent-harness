import { desc, eq } from "drizzle-orm";

import { listLocationUsers } from "@/lib/crm/users";
import { getDb } from "@/lib/db/client";
import { oauthTokens } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

async function resolveInstalledLocationId(): Promise<string | null> {
  const fromEnv = process.env.HIGHLEVEL_LOCATION_ID?.trim();
  if (fromEnv) return fromEnv;

  const [row] = await getDb()
    .select({ entityId: oauthTokens.entityId })
    .from(oauthTokens)
    .where(eq(oauthTokens.kind, "Location"))
    .orderBy(desc(oauthTokens.updatedAt))
    .limit(1);
  return row?.entityId ?? null;
}

export async function GET() {
  const locationId = await resolveInstalledLocationId();
  if (!locationId) {
    return Response.json(
      {
        error:
          "No HighLevel location is authorized. Install the app and complete OAuth for a location before loading users.",
      },
      { status: 400 },
    );
  }

  const result = await listLocationUsers(locationId);
  if ("error" in result) {
    return Response.json({ error: result.error, users: [] }, { status: 502 });
  }

  const users = result.users.map((u) => ({ id: u.id, name: u.name, email: u.email }));
  return Response.json({ users });
}