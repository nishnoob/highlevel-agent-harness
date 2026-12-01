import { log } from "@/lib/logger";
import { listProviderModels } from "@/lib/llm/openrouter-models";

export const revalidate = 3600;

export async function GET() {
  try {
    return Response.json({ models: await listProviderModels() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load OpenRouter models";
    log.error("agent-models", "failed to load OpenRouter model list", { error: message });
    return Response.json({ error: message }, { status: 502 });
  }
}
