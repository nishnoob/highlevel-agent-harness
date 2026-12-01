# Team of One: Detailed Ownership Notes

This is the long-form companion to the summary in the [README](../README.md#team-of-one-ownership--execution). I built the Open Road Dealership assistant alone, so each role below is a decision set I owned, not a handoff. Each section ends with the signal it is meant to show.

Deeper references: [product.md](product.md) (rules and UX), [engineering.md](engineering.md) (architecture and trade-offs), [qa.md](qa.md) (eval suites), [phases.md](phases.md) (what shipped when).

---

## 1. Product: deciding what to build

**Who the assistant serves.** Prospective buyers of certified pre-owned cars at Open Road Dealership, a fictional dealer in Bengaluru. They arrive on the storefront, open the chat, and want quick, accurate answers about:

- **Inventory:** which vehicles fit their needs and budget (six assignment vehicles in `src/data/inventory.json`).
- **Financing and pricing:** EMI, loan eligibility, discounts.
- **Warranty, policies, and ownership:** warranty terms, the 150-point inspection, booking and hold rules, refunds.
- **Visits:** showroom hours, test drives, and booking a slot.

**Scope, chosen deliberately.** The assistant does four jobs, each with a named mechanism:

| Job | Mechanism | Why it is in v1 |
| --- | --- | --- |
| Answer policy and vehicle questions | Selective RAG (`search_knowledge_base`) | Most questions are answerable from documented policy |
| Capture budget, preferred time, and contact details | `update_contact_field` | Makes the lead usable for the sales team |
| Book showroom visits | Calendar tools, confirm-before-book | The main conversion step |
| Escalate to a human | `handover_to_human` | Needed for anything the bot must not decide |

**What I chose not to build.** The assistant does not quote EMI, confirm loan approval, promise discounts, process refunds, or confirm stock availability. Those depend on staff or lenders, so the assistant refers them onward instead of guessing. I also deferred reschedule and cancel for appointments, resuming a chat after handover, and ingesting replies that staff type directly in the HighLevel UI. A generic "answer everything" chatbot would have needed all of these, and none of them would have been reliable in the time available.

**What a successful interaction means.** I wrote this down before building, and the eval suites enforce it:

- The right tool runs at the right time. For example, a booking happens only after the customer confirms one specific slot.
- Factual claims are grounded in the knowledge base, or the assistant says it does not know.
- Out-of-scope topics are declined honestly, and handover fires when the rules require it.
- The customer gets one reply per message, and the reply is actually delivered.

**Signal:** An ambiguous brief ("a chatbot for a car dealership") became a bounded product with named jobs, explicit exclusions, and a definition of success that tests can check.

---

## 2. Design: deciding how it should work

**Conversation design.** The assistant is one conversational channel, the HighLevel Live Chat widget. I did not build a custom chat UI or streaming, because the assignment is about the harness, and the widget already handles the customer experience. Replies arrive as one message after the model finishes. The conversation is kept natural with a bounded memory: the last 50 messages, with no summarization. The trade-off is that very long chats lose early context. I accepted that for v1.

**Ambiguity, missing information, and irrelevant questions.**

- Greetings and small talk do not touch the knowledge base. Retrieval runs only when the model decides a question needs it, so chit-chat stays fast and cheap.
- Ambiguous and follow-up questions have their own retrieval eval categories, so vague wording is tested, not just clean questions.
- Out-of-scope requests (for example, booking a flight) are declined. Under the handover rules, out-of-scope topics, explicit requests for a person, and frustration also route to a human.

**Human handover.** Handover is a hard disconnect. After the closing message is delivered, the bot stops replying in that conversation. I chose this over a "mute and store" mode so the bot can never contradict a staff member who has taken over. The cost is that the operator inbox does not show customer messages sent after handover. Each handover tags the contact and assigns an owner in HighLevel, and the handover carries a short summary for staff. Handover commits its local state only after the send succeeds.

**Website.** The storefront is one scrolling page: hero, vehicle grid, why-us, showroom, and footer. It gives enough dealership context to build trust, but the chat stays the main action. The **Chat with us** button and each vehicle's **Enquire** button open the same widget. HighLevel's widget API has no supported way to prefill a message, so an enquiry opens a generic chat rather than a pre-filled one. The buttons stay disabled until the widget script loads, so they never fail silently.

**Operator experience.** The operator view at `/developers` is inbox-first. It shows the conversation, each agent reply's run status, and which tools ran. A run still pending after about five minutes is marked **interrupted**. For deep debugging I used Langfuse instead of building a custom trace page, which kept the operator UI small while still giving full prompt and token detail.

**Failure states, not just happy paths.** Every failure path has a designed outcome: a double-text cancels the previous reply and gives one answer to the latest message, a missing knowledge-base match produces an honest "I don't have that", a slot taken in the meantime triggers a fresh availability lookup, and a failed reply send does not record a reply the customer never received.

**Signal:** The design covers how the assistant talks, what it refuses, when it hands off, and what the customer and staff see when something goes wrong.

---

## 3. Engineering: building the solution

**Architecture.** The webhook route does four things: verify the signature, claim the event in `webhook_events` to dedupe it, store the inbound message, and return 200 quickly. The turn itself runs after the response in `runAgentTurn()` (`src/lib/harness/run-turn.ts`). That keeps HighLevel's webhook fast and keeps the agent logic independent of Next.js routing.

**Separating business configuration from orchestration.** The harness is generic. The business lives in replaceable parts:

| Business-specific | Where it lives | Harness equivalent |
| --- | --- | --- |
| Persona, rules, model choice | `agent_config` in Postgres (edited at `/developers`) | Loaded per turn |
| Policies, vehicles, support content | `knowledge-base/**/*.md`, ingested with `npm run kb:ingest` | `src/lib/kb/` (chunk, embed, search) |
| Vehicle catalogue | `src/data/inventory.json` | Read by the storefront and KB |
| Enabled skills and their settings | `skills` and `tool_settings` tables | `src/lib/skills/` registry |

I did not finish this separation perfectly. The `search_knowledge_base` tool description in `src/lib/skills/tools/search-knowledge-base.ts` names "Open Road Dealership" directly. Moving that name into configuration is on the list.

**Tools and skills.** Tools and skills are registered separately. The skill registry resolves which tools are active for each turn, and a `prepareStep` hook enforces order, for example checking availability before booking. Handover is a terminal tool, so the turn ends after it. Tool calls and their results are stored in `messages.parts` and replayed in the window, so a later turn knows which slot was booked without re-querying the calendar. Adding a capability means writing one skill module and registering it, rather than editing the orchestration loop.

**Integrations.** HighLevel is the system of record for CRM actions:

- OAuth with tokens stored in Postgres and refreshed lazily when they expire.
- Conversation messages: inbound webhook, outbound reply, and a one-time history backfill per conversation.
- Contacts (fields, tags, owner), calendars (free slots, appointment creation with slot-conflict handling), and users (for the handover owner).

OpenRouter provides the models, so one API key covers OpenAI, Anthropic, and Google families and lets the model be switched from configuration. Embeddings for retrieval use the same gateway.

**Data ownership.** Postgres holds the local record of conversations, messages, and agent runs, so the inbox and the context window never need a HighLevel read on each turn. Langfuse holds observability data only. Losing Langfuse loses traces, not conversations.

**Observability.** Each turn is one Langfuse trace, `agent.turn`, nested under the webhook span when present. Child spans cover backfill, context assembly, RAG retrieval, LLM generation with tool calls, CRM calls, and the send. The Langfuse trace id is stored on each agent run, so the inbox links straight to it. Trace export failures are logged and never block a reply.

**Latency and error handling.**

- Abort-and-supersede: a new customer message cancels the in-flight turn for the same contact, so double-texts get one coherent reply.
- Each run's status (`pending`, `completed`, `failed`, `aborted`) and error code are stored, so failures are visible without reading logs.
- Trade-offs I accepted and documented: return-before-processing means a crash mid-turn loses that turn until the planned startup sweep exists, and the turn lock is in-process, so it would not be safe across multiple instances.

**Decisions and trade-offs at a glance:**

| Decision | Trade-off |
| --- | --- |
| Claim-first webhook dedupe | Duplicates never start a second turn; the claim must be released if ingest fails |
| Own message store, one-time backfill | No per-turn HighLevel history read; replies typed only in HighLevel are invisible to the agent |
| Selective RAG as a tool | Zero retrieval cost on non-knowledge turns; the model must choose to search |
| Inline skill instructions, no lazy loading | Larger prompt; avoids an extra model round-trip per turn |
| Langfuse instead of a custom trace UI | Reviewers need a Langfuse login; less UI to build and secure |

**Signal:** The architecture separates the reusable harness from business content, the decisions have documented costs, and the gaps are named rather than hidden.

---

## 4. QA: establishing confidence in the solution

For an AI agent, a conversation that looks right once says little. I built three repeatable eval suites that send real messages through the production webhook handler on a production build, against a HighLevel sandbox, and I check behavior at several levels.

**Functional: did it do the right thing?**

- Deterministic checks run first: which tools were called, CRM readbacks (did the contact field actually change), and invariants. An LLM judge is used only for things a rule cannot check.
- Booking covers the full flow with live calendar data: happy path, date resolution, confirmation gating, slot taken, and no availability. Four invariants (premature booking, duplicate booking, wrong time, and data leak) are reported first.

**Retrieval: is it grounded and honest?**

- 28 cases across categories: knowledge-base lookups, chit-chat, skill-only turns, ambiguous questions, follow-ups, and questions the knowledge base does not answer.
- Scoring covers whether retrieval triggered, ranking (precision, recall, MRR), groundedness, abstention, required and forbidden facts, and latency.
- Negative cases encode the abstention rules: sunroof on the Creta, EMI for the Seltos, a ₹50,000 discount, loan approval guarantees, and the exact showroom address. The assistant must not invent these.

**Behavioral: does it hand off and stop at the right time?**

- Handover (27 cases): must-fire and must-not-fire cases, reason accuracy, terminality (the bot stops after handover), CRM tag and owner readback, and a judge for the closing message and summary.
- Follow-up probes check that the bot stays silent after handover.

**Regression: did a change break something that worked?**

- `npm run eval:all` runs all three suites across the three model families. Runs are compared by git SHA and dataset hashes stored in `results.json`, so a prompt, knowledge-base, or model change can be checked against the previous run.

**Root-cause analysis, not just scores.** The first baseline run produced many failures that were not model problems. The main causes were a 1,200-character chunk cap that split policy text, evaluator false negatives, and gaps in the prompt. Fixing those moved the dataset hash, so later comparisons are made by hash, not by memory. Langfuse traces let me open a failing run and see the retrieved chunks, the prompt, and the tool calls that led to the reply.

**Trust in the judges.** Judges are scored against labelled sets with a 90% agreement target and zero hard false-passes. Until calibration passes, judge-heavy scores are treated as directional. Judges come from model families outside the ones under test, so no provider grades itself.

**Honest gaps.**

| Gap | Notes |
| --- | --- |
| No CI pipeline | Evals are manual local runs |
| Booking quality is report-only | No enforced pass threshold yet |
| Some live widget scenarios unchecked | Several phase logs list handover and booking live tests as incomplete |
| Cost not reproducible from reports | `results.json` does not store token usage |
| No unified dashboard | Three report directories |

**Signal:** I did not treat the work as done because it worked once. Each claim is backed by a repeatable test, a comparison method, and a trace I can open when something fails.

---

## Trade-offs across roles

Some decisions sat across two or more roles. These are the ones I made by weighing them explicitly:

- **Product vs. Engineering:** I shipped a reliable core journey and deferred reschedule, resume-after-handover, and staff-reply ingestion. I also built a progressive skill-loading step, found the extra model round-trip too costly for latency, and reverted it.
- **Product vs. Engineering (quality):** I chose abstention and staff referral over guessing on finance, refunds, discounts, and availability. A wrong promise to a customer costs more than a deferred answer.
- **Design vs. Engineering:** I kept the storefront simple and used Langfuse for trace depth instead of a custom inspector.
- **Design vs. Engineering (handover):** I chose a hard disconnect so the bot cannot contradict staff, at the cost of inbox completeness after handover.
- **Engineering vs. QA:** I invested in per-run traces and three eval suites on the real webhook path, rather than relying on manual widget clicks.
- **Speed vs. Maintainability:** I kept the harness and business content separate, with one known exception (the dealership name in the search tool description).

## How I managed the trade-offs

I was working alone, so I could not hand off depth in one area to a specialist in another. I did three things about that. I kept the scope narrow enough to finish the core journey well. I put the architecture in place that the rest of the roadmap depends on. And I made testing and observability part of the build from the start, so every change could be checked for whether it took the right action, not just whether it produced a reply.
