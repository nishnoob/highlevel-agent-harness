import { listSkillDashboardItems } from "@/lib/skills/dashboard-schemas";

export const dynamic = "force-dynamic";

export async function GET() {
  const skills = await listSkillDashboardItems();
  return Response.json({ skills });
}