import { patchSkillBodySchema, patchSkillDashboardItem, removeSkillDashboardItem } from "@/lib/skills/dashboard-schemas";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  const { id } = await context.params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = patchSkillBodySchema.safeParse(json);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid request body",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const result = await patchSkillDashboardItem(id, parsed.data);
  if (!result.ok) {
    if (result.status === 404) {
      return Response.json({ error: `Unknown skill: ${id}` }, { status: 404 });
    }
    return Response.json(
      {
        error: result.error,
        fieldErrors: result.fieldErrors,
      },
      { status: 400 },
    );
  }

  return Response.json({ skill: result.skill, toolSettingsGroups: result.toolSettingsGroups });
}

export async function DELETE(_req: Request, context: RouteContext) {
  const { id } = await context.params;
  const result = await removeSkillDashboardItem(id);
  if (!result.ok) {
    if (result.status === 404) {
      return Response.json({ error: `Unknown skill: ${id}` }, { status: 404 });
    }
    return Response.json({ error: "Built-in skills cannot be deleted" }, { status: 403 });
  }
  return Response.json({ ok: true });
}