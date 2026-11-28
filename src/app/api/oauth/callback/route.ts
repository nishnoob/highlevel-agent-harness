import { exchangeCodeForToken } from "@/lib/highlevel";

export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code");
  if (!code) {
    console.error("[oauth] callback called without ?code");
    return new Response("Missing code", { status: 400 });
  }

  const result = await exchangeCodeForToken(code);
  if (!result.ok) {
    console.error(`[oauth] authorization FAILED (HTTP ${result.status}): ${result.error} (response fields: ${result.keys.join(", ") || "none"})`);
    return new Response("Authorization failed - see server logs", { status: 502 });
  }

  const label = result.kind === "Location" ? "location" : "agency (company)";
  console.log(`[oauth] authorization SUCCEEDED for ${label} ${result.id} (access token expires in ${result.expiresIn}s)`);
  return new Response(`App authorized for ${label} ${result.id}. You can close this tab.`);
}
