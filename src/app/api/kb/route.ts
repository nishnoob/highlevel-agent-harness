import { getKbStats, listKbDocuments } from "@/lib/db/kb";

export const dynamic = "force-dynamic";

export async function GET() {
  const [stats, documents] = await Promise.all([getKbStats(), listKbDocuments()]);
  return Response.json({ stats, documents });
}