import { listConversations } from "@/lib/db/conversations";

export async function GET() {
  const items = await listConversations(50);
  return Response.json({ items });
}