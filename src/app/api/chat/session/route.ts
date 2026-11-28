import { getConfiguredLocationId, upsertContact } from "@/lib/highlevel";
import { sessionSchema } from "@/lib/chat-schemas";

export async function POST(req: Request) {
  const locationId = getConfiguredLocationId();
  if (!locationId) {
    return Response.json({ error: "HIGHLEVEL_LOCATION_ID is not configured" }, { status: 500 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = sessionSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const result = await upsertContact(locationId, parsed.data.name, parsed.data.email);
  if ("error" in result) {
    return Response.json({ error: result.error }, { status: 502 });
  }

  return Response.json({ contactId: result.contactId });
}