import { exchangeCodeForToken } from "@/lib/highlevel";
import { log } from "@/lib/logger";

export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code");
  if (!code) {
    log.error("oauth", "callback called without ?code");
    return new Response("Missing code", { status: 400 });
  }

  const result = await exchangeCodeForToken(code);
  if (!result.ok) {
    log.error("oauth", "authorization failed", {
      httpStatus: result.status,
      error: result.error,
      responseFields: result.keys.join(", ") || "none",
    });
    return new Response("Authorization failed - see server logs", { status: 502 });
  }

  const label = result.kind === "Location" ? "location" : "agency (company)";
  log.info("oauth", "authorization succeeded", {
    entity: label,
    id: result.id,
    expiresInSec: result.expiresIn,
  });
  return new Response(`App authorized for ${label} ${result.id}. You can close this tab.`);
}
