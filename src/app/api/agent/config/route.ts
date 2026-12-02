import { agentConfigSchema } from "@/lib/agent/config-schemas";
import { getAgentConfig, setAgentConfig } from "@/lib/agent/config-store";
import { isOpenRouterConfigured } from "@/lib/llm/registry";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    config: await getAgentConfig(),
    openRouterConfigured: isOpenRouterConfigured(),
  });
}

export async function PUT(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = agentConfigSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid configuration",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const saved = await setAgentConfig(parsed.data);
  log.info("agent-config", "updated active config", {
    provider: saved.provider,
    model: saved.model,
    temp: saved.temperature,
    reasoningEffort: saved.reasoningEffort,
  });

  return Response.json({
    config: saved,
    openRouterConfigured: isOpenRouterConfigured(),
  });
}