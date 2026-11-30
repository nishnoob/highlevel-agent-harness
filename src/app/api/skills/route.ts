import {
  createSkillDashboardItem,
  createSkillFormSchema,
  listSkillDashboardItems,
} from "@/lib/skills/dashboard-schemas";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await listSkillDashboardItems();
  return Response.json(payload);
}

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createSkillFormSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid request body",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const result = await createSkillDashboardItem(parsed.data);
  if (!result.ok) {
    return Response.json(
      {
        error: result.error,
        fieldErrors: result.fieldErrors,
      },
      { status: result.status },
    );
  }

  return Response.json(
    { skill: result.skill, toolSettingsGroups: result.toolSettingsGroups },
    { status: 201 },
  );
}