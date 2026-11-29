import { getTraceById } from "@/lib/db/traces";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: RouteParams) {
  const { id } = await params;
  const trace = await getTraceById(id);
  if (!trace) {
    return Response.json({ error: "Trace not found" }, { status: 404 });
  }
  return Response.json({ trace });
}