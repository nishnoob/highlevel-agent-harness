function langfuseProjectBase(): string | null {
  const base = process.env.NEXT_PUBLIC_LANGFUSE_BASE_URL?.trim();
  const projectId = process.env.NEXT_PUBLIC_LANGFUSE_PROJECT_ID?.trim();
  if (!base || !projectId) return null;
  return `${base.replace(/\/$/, "")}/project/${projectId}`;
}

export function observabilityUrl(): string | null {
  const projectBase = langfuseProjectBase();
  if (!projectBase) return null;
  return `${projectBase}/traces`;
}

export function traceUrl(traceId: string): string | null {
  const projectBase = langfuseProjectBase();
  if (!projectBase || !traceId.trim()) return null;
  return `${projectBase}/traces/${encodeURIComponent(traceId)}`;
}

export function sessionUrl(conversationId: string): string | null {
  const projectBase = langfuseProjectBase();
  if (!projectBase || !conversationId.trim()) return null;
  return `${projectBase}/sessions/${encodeURIComponent(conversationId)}`;
}