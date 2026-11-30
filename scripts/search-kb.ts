import { DEFAULT_RAG_THRESHOLD, DEFAULT_RAG_TOP_K } from "@/lib/kb/constants";
import { searchKnowledgeBase } from "@/lib/kb/search";

function cliQueryArgs(): string[] {
  const args = process.argv.slice(2);
  if (args[0]?.endsWith(".ts")) {
    return args.slice(1);
  }
  return args;
}

async function main() {
  const query = cliQueryArgs().join(" ").trim();
  if (!query) {
    console.error('Usage: npm run kb:search -- "your question"');
    process.exit(1);
  }

  const threshold = DEFAULT_RAG_THRESHOLD;
  const topK = Math.max(DEFAULT_RAG_TOP_K, 8);

  const result = await searchKnowledgeBase({ query, topK, ragThreshold: 0 });

  console.log(`Query: ${query}`);
  console.log(`Threshold (for agent): ${threshold}`);
  console.log("");

  if (result.status === "no_relevant_results") {
    console.log("No chunks above agent threshold (showing all candidates):");
    for (const c of result.candidates) {
      const pass = c.score >= threshold ? "PASS" : "below";
      console.log(`  [${pass}] ${c.score.toFixed(3)} — ${c.title} — ${c.section}`);
    }
    return;
  }

  for (const row of result.results) {
    const pass = row.score >= threshold ? "PASS" : "below";
    console.log(`[${pass}] ${row.score.toFixed(3)} — ${row.title} — ${row.section}`);
    console.log(row.content.split("\n").slice(0, 4).join("\n"));
    console.log("");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});