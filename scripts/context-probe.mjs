#!/usr/bin/env node
/**
 * Fire sequential InboundMessage webhooks and print turn timing hints.
 * Count HighLevel history GETs in the dev server terminal:
 *   grep '\[highlevel\] GET /conversations/' 
 *
 * Requires: npm run dev, SKIP_WEBHOOK_VERIFY=true, env vars for HighLevel + OPENROUTER.
 *
 * Usage:
 *   node scripts/context-probe.mjs --base http://localhost:3000 --location LOCATION --contact CONTACT --conversation CONV
 */

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const base = getArg("--base", process.env.PROBE_BASE ?? "http://localhost:3000");
const locationId = getArg("--location", process.env.HIGHLEVEL_LOCATION_ID);
const contactId = getArg("--contact", process.env.PROBE_CONTACT_ID);
const conversationId = getArg("--conversation", process.env.PROBE_CONVERSATION_ID);
const turns = Number(getArg("--turns", "3"));

if (!locationId || !contactId || !conversationId) {
  console.error(
    "Missing --location, --contact, or --conversation (or HIGHLEVEL_LOCATION_ID / PROBE_CONTACT_ID / PROBE_CONVERSATION_ID)",
  );
  process.exit(1);
}

const bodies = ["Probe turn 1: hello", "Probe turn 2: follow up", "Probe turn 3: third message"];

async function postWebhook(i) {
  const messageId = `probe-${Date.now()}-${i}`;
  const payload = {
    type: "InboundMessage",
    direction: "inbound",
    locationId,
    contactId,
    conversationId,
    messageType: "Live_Chat",
    chatWidgetId: "probe-widget",
    messageId,
    body: bodies[i % bodies.length],
    dateAdded: new Date().toISOString(),
  };

  const t0 = Date.now();
  const res = await fetch(`${base}/api/webhooks/highlevel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const elapsed = Date.now() - t0;
  const json = await res.json().catch(() => ({}));
  console.log(`Turn ${i + 1}: webhook HTTP ${res.status} ack ${elapsed}ms`, json);
  return { messageId, elapsed };
}

async function main() {
  console.log(`Probing ${turns} turns → ${base}`);
  console.log(`conversationId=${conversationId} contactId=${contactId}`);
  console.log("Watch dev server for [highlevel] GET and [context] source= lines.\n");

  for (let i = 0; i < turns; i++) {
    await postWebhook(i);
    await new Promise((r) => setTimeout(r, 8000));
  }

  console.log("\nDone. Iteration 2 expectation: one GET per turn.");
  console.log("Iteration 3 expectation: one GET on first turn (cold), then cache-hit only.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});