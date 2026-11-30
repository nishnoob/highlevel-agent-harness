import { ingestKnowledgeBase, printIngestSummary } from "@/lib/kb/ingest";

async function main() {
  const force = process.argv.includes("--force");
  const dryRun = process.argv.includes("--dry-run");

  const result = await ingestKnowledgeBase({ force, dryRun });
  printIngestSummary(result);

  if (dryRun) {
    console.log("(dry run — no database writes)");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});