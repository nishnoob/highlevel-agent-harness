import { createPublicKey, verify } from "node:crypto";

// Ed25519 public key for the X-GHL-Signature header, copied from
// https://marketplace.gohighlevel.com/docs/webhook/WebhookIntegrationGuide/index.html
// (The legacy X-WH-Signature RSA header was deprecated on 2026-09-01, so it is not supported.)
const GHL_PUBLIC_KEY = createPublicKey(`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAi2HR1srL4o18O8BRa7gVJY7G7bupbN3H9AwJrHCDiOg=
-----END PUBLIC KEY-----`);

// `rawBody` must be the exact request body text HighLevel sent (not re-serialized JSON).
export function verifyWebhookSignature(rawBody: string, headers: Headers): { ok: boolean; reason?: string } {
  const signature = headers.get("x-ghl-signature");
  if (!signature || signature === "N/A") return { ok: false, reason: "missing X-GHL-Signature header" };
  try {
    const ok = verify(null, Buffer.from(rawBody, "utf8"), GHL_PUBLIC_KEY, Buffer.from(signature, "base64"));
    return ok ? { ok } : { ok, reason: "signature does not match body" };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "verify error" };
  }
}
