/**
 * Empirical probes for HighLevel contact tag + owner APIs used by the handover eval cleanup path.
 * Run: npm run eval:handover:crm-spike
 */
import { listLocationUsers } from "@/lib/crm/users";

import { ensureEvalContactAndConversation } from "../../retrieval/runner/setup";
import {
  addContactTagsForEval,
  putContactOwnerForEval,
  readCrmState,
  type CrmContext,
} from "./crm";
import { HighLevelHttpError, resolveToken } from "../../retrieval/runner/http";

const SPIKE_TAG = "handover-eval-spike";
const CONTACTS_API_VERSION = "2021-07-28";

type Row = { check: string; pass: boolean; detail: string };

function printTable(rows: Row[]): void {
  const wCheck = Math.max(5, ...rows.map((r) => r.check.length));
  const wPass = 4;
  console.log(`${"CHECK".padEnd(wCheck)}  ${"PASS".padEnd(wPass)}  DETAIL`);
  console.log(`${"-".repeat(wCheck)}  ${"-".repeat(wPass)}  ${"-".repeat(40)}`);
  for (const r of rows) {
    console.log(`${r.check.padEnd(wCheck)}  ${(r.pass ? "yes" : "no").padEnd(wPass)}  ${r.detail}`);
  }
  const failed = rows.filter((r) => !r.pass).length;
  console.log(`\n${failed === 0 ? "OVERALL PASS" : `OVERALL FAIL (${failed} checks)`}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function deleteContactTags(ctx: CrmContext, tags: string[]): Promise<void> {
  const step = "spike.contacts.delete_tags";
  const token = await resolveToken(ctx.locationId, step);
  let res: Response;
  try {
    res = await fetch(`https://services.leadconnectorhq.com/contacts/${ctx.contactId}/tags`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        Version: CONTACTS_API_VERSION,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tags }),
    });
  } catch (err) {
    throw new HighLevelHttpError({
      step,
      status: 0,
      bodySnippet: err instanceof Error ? err.message : String(err),
    });
  }
  const text = await res.text();
  if (!res.ok) {
    throw new HighLevelHttpError({ step, status: res.status, bodySnippet: text });
  }
}

async function waitForTagAbsent(ctx: CrmContext, tag: string, maxMs: number): Promise<number | null> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const state = await readCrmState(ctx);
    if (!state.tags.includes(tag)) return Date.now() - start;
    await sleep(200);
  }
  return null;
}

async function waitForOwner(
  ctx: CrmContext,
  predicate: (ownerId: string | null) => boolean,
  maxMs: number,
): Promise<number | null> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const state = await readCrmState(ctx);
    if (predicate(state.assignedTo)) return Date.now() - start;
    await sleep(200);
  }
  return null;
}

type ClearTry = { label: string; patch: Record<string, unknown> | "omit" };

async function tryOwnerClear(ctx: CrmContext, t: ClearTry): Promise<{ cleared: boolean; lagMs: number | null; error: string | null }> {
  try {
    if (t.patch === "omit") {
      await putContactOwnerForEval(ctx, {});
    } else {
      await putContactOwnerForEval(ctx, t.patch);
    }
    const lagMs = await waitForOwner(ctx, (o) => o === null, 5_000);
    return { cleared: lagMs !== null, lagMs, error: null };
  } catch (err) {
    return { cleared: false, lagMs: null, error: err instanceof Error ? err.message : String(err) };
  }
}

async function restoreOwner(ctx: CrmContext, ownerId: string | null): Promise<boolean> {
  try {
    if (ownerId) {
      await putContactOwnerForEval(ctx, { assignedTo: ownerId });
    } else {
      const attempts: ClearTry[] = [
        { label: "null", patch: { assignedTo: null } },
        { label: "empty", patch: { assignedTo: "" } },
        { label: "omit", patch: "omit" },
      ];
      for (const a of attempts) {
        const r = await tryOwnerClear(ctx, a);
        if (r.cleared) return true;
      }
      return false;
    }
    const ok = await waitForOwner(ctx, (o) => o === ownerId, 5_000);
    return ok !== null;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const rows: Row[] = [];
  let ctx: CrmContext | null = null;
  let snapshot: { tags: string[]; assignedTo: string | null } | null = null;
  let testUserId: string | null = null;
  let ownerClearWinner: string | null = null;
  let tagDeleteLagMs: number | null = null;
  let ownerAssignLagMs: number | null = null;

  try {
    const evalCtx = await ensureEvalContactAndConversation();
    ctx = { locationId: evalCtx.locationId, contactId: evalCtx.contactId };

    const original = await readCrmState(ctx);
    snapshot = { tags: [...original.tags], assignedTo: original.assignedTo };

    rows.push({
      check: "(a) GET contact fields",
      pass: true,
      detail: `tags=${JSON.stringify(original.tags)} assignedTo=${original.assignedTo ?? "null"}`,
    });

    await addContactTagsForEval(ctx, [SPIKE_TAG]);
    const withTag = await readCrmState(ctx);
    const tagAdded = withTag.tags.includes(SPIKE_TAG);
    rows.push({
      check: "(b) POST spike tag",
      pass: tagAdded,
      detail: tagAdded ? "tag visible on read-back" : `tags=${JSON.stringify(withTag.tags)}`,
    });

    if (tagAdded) {
      await deleteContactTags(ctx, [SPIKE_TAG]);
      tagDeleteLagMs = await waitForTagAbsent(ctx, SPIKE_TAG, 8_000);
      const afterDelete = await readCrmState(ctx);
      rows.push({
        check: "(b) DELETE spike tag",
        pass: !afterDelete.tags.includes(SPIKE_TAG),
        detail:
          tagDeleteLagMs !== null
            ? `removed; read lag ~${tagDeleteLagMs}ms`
            : `still present after 8s: ${JSON.stringify(afterDelete.tags)}`,
      });
    } else {
      rows.push({ check: "(b) DELETE spike tag", pass: false, detail: "skipped (add failed)" });
    }

    const users = await listLocationUsers(ctx.locationId);
    if ("error" in users || users.users.length === 0) {
      rows.push({
        check: "(c) owner assign/clear",
        pass: false,
        detail: "error" in users ? users.error : "no location users to test with",
      });
    } else {
      testUserId = users.users[0]!.id;
      const baseline = snapshot.assignedTo;

      await putContactOwnerForEval(ctx, { assignedTo: testUserId });
      ownerAssignLagMs = await waitForOwner(ctx, (o) => o === testUserId, 8_000);
      const assigned = await readCrmState(ctx);
      rows.push({
        check: "(c) PUT assign owner",
        pass: assigned.assignedTo === testUserId,
        detail:
          ownerAssignLagMs !== null
            ? `assignedTo=${assigned.assignedTo}; lag ~${ownerAssignLagMs}ms`
            : `expected ${testUserId}, got ${assigned.assignedTo ?? "null"}`,
      });

      const clears: ClearTry[] = [
        { label: "assignedTo:null", patch: { assignedTo: null } },
        { label: "assignedTo:''", patch: { assignedTo: "" } },
        { label: "omit assignedTo", patch: "omit" },
      ];

      for (const c of clears) {
        await putContactOwnerForEval(ctx, { assignedTo: testUserId });
        await waitForOwner(ctx, (o) => o === testUserId, 5_000);
        const r = await tryOwnerClear(ctx, c);
        if (r.cleared && !ownerClearWinner) ownerClearWinner = c.label;
        rows.push({
          check: `(c) clear via ${c.label}`,
          pass: r.cleared,
          detail: r.error
            ? r.error
            : r.cleared
              ? `assignedTo empty; read lag ~${r.lagMs ?? "?"}ms`
              : "still assigned after 5s",
        });
      }

      const restored = await restoreOwner(ctx, baseline);
      const afterRestore = await readCrmState(ctx);
      rows.push({
        check: "(c) restore baseline owner",
        pass: restored && afterRestore.assignedTo === baseline,
        detail: `baseline=${baseline ?? "null"} now=${afterRestore.assignedTo ?? "null"}`,
      });
    }

    if (tagDeleteLagMs !== null || ownerAssignLagMs !== null) {
      const parts = [
        tagDeleteLagMs !== null ? `tag-delete ~${tagDeleteLagMs}ms` : null,
        ownerAssignLagMs !== null ? `owner-assign ~${ownerAssignLagMs}ms` : null,
      ].filter(Boolean);
      rows.push({
        check: "(d) read-after-write lag",
        pass: true,
        detail: parts.join("; ") || "no writes measured",
      });
    } else {
      rows.push({ check: "(d) read-after-write lag", pass: false, detail: "no successful write/read pairs" });
    }

    if (ownerClearWinner) {
      console.log(`\nOwner clear winner: ${ownerClearWinner} (update OWNER_CLEAR_STRATEGY in crm.ts if needed)\n`);
    }

    printTable(rows);
  } catch (err) {
    rows.push({
      check: "spike runtime",
      pass: false,
      detail: err instanceof Error ? err.message : String(err),
    });
    printTable(rows);
    process.exitCode = 1;
  } finally {
    if (ctx && snapshot) {
      try {
        const state = await readCrmState(ctx);
        const extra = state.tags.filter((t) => t === SPIKE_TAG);
        if (extra.length > 0) await deleteContactTags(ctx, [SPIKE_TAG]);
        for (const t of snapshot.tags) {
          if (!(await readCrmState(ctx)).tags.includes(t)) {
            await addContactTagsForEval(ctx, [t]);
          }
        }
        const currentTags = (await readCrmState(ctx)).tags;
        for (const t of currentTags) {
          if (t === SPIKE_TAG) continue;
          if (!snapshot.tags.includes(t)) {
            await deleteContactTags(ctx, [t]);
          }
        }
        await restoreOwner(ctx, snapshot.assignedTo);
      } catch (restoreErr) {
        console.error("Restore failed:", restoreErr instanceof Error ? restoreErr.message : restoreErr);
        process.exitCode = 1;
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});