# Product and design

What the agent is for, how it should behave, and how operators inspect it. Engineering mechanics are in [engineering.md](engineering.md). Quality measurement is in [qa.md](qa.md).

## Product scope

**Domain:** Open Road Dealership — fictional certified pre-owned dealer in Bengaluru. Static inventory on the storefront (`src/data/inventory.json`, six vehicles from the assignment). Eighteen knowledge-base documents (drafted and reviewed) cover business, vehicles, policies, and support.

**Channel:** HighLevel **embedded Live Chat** on `/`. The customer never uses a custom app chat UI. The agent is the only automated sender in scope; handover stops the bot for that conversation thread.

**Core jobs**

| Job | Mechanism |
| --- | --- |
| Answer policy and vehicle questions | Selective RAG (`search_knowledge_base`) |
| Capture budget, preferred time, contact details | `update_contact_field` |
| Book showroom visits | Calendar tools with confirmation gating |
| Escalate to humans | `human_handover` on explicit request, frustration, or out-of-scope topics |

## Product rules and trade-offs

**No custom chat / no streaming.** The assignment targets harness building, not front-end chat. Replies are one outbound message after the model finishes. Trade-off: no typing indicator from our stack (widget handles UX).

**Abstention and staff verification.** Docs and prompt require honesty when the KB is silent or insufficient: do not confirm availability, EMI, loan approval, discounts, refunds, or exceptions without staff. Negative retrieval cases in the eval dataset enforce this.

**Confirm before booking.** The agent must not create an appointment without clear confirmation of one specific slot.

**Handover is a hard disconnect.** After a successful closing message, the webhook ignores further customer messages in that conversation (not a mute-and-store mode). Trade-off: the developer inbox does not show post-handover customer messages even if staff continue in HighLevel.

**Bounded memory.** Last **50** messages in the model window, no summarization. Trade-off: very long chats lose early context.

**Intentionally out of scope (v1):** reschedule/cancel appointments, resume after handover, ingesting staff-typed replies from HighLevel UI.

## Design decisions

### Storefront

Single scrolling page: hero, vehicle grid, why-us, showroom, footer. **Chat with us** and per-vehicle **Enquire** buttons call `leadConnector.chatWidget.openWidget()`. Buttons stay disabled until the widget script loads.

HighLevel’s public widget API has no supported **prefill** for enquiry text; enquiry buttons open the same widget as generic chat.

### Operator UI (`/developers`)

- **Inbox** — Primary surface for humans building or reviewing the agent. Two columns: conversation list ordered by `last_message_at`, thread from local `messages`. Poll every **3 seconds** (no SSE). Agent bubbles show **run status** (`completed` / `failed` / `aborted` / **interrupted** when `pending` ~5+ minutes). Collapsed **skill/tool summary** above agent messages; skill names link to Skills config. **Handed over** state: badge in list, reason and summary in thread footer.
- **Knowledge base** — Read-only view of ingested docs and chunks after `npm run kb:ingest`.
- **Model & Prompt** — Provider family, OpenRouter slug, system prompt, temperature (stored in Postgres).
- **Skills** — Enable skills, per-skill tool toggles and settings (calendar, handover tag/owner, RAG threshold, etc.).

**Why inbox over a custom trace UI for day-to-day work:** Operators need conversation truth (who said what, did the run succeed) from Postgres. Deep debugging (full prompt, per-step tokens, tool payloads) is delegated to Langfuse — see below.

### Langfuse for inspection

**Decision:** Ship a thin inbox plus **local Langfuse** for observability depth instead of maintaining a bespoke `/traces` inspector.

| Reason | Implication |
| --- | --- |
| Observability data is disposable; Postgres is the system of record | Losing Langfuse volumes does not lose messages or runs |
| Local-only stack keeps PII on the dev machine | Not suitable for public trace URLs without review |
| Prompt/token views are standard in Langfuse | Less custom UI to build and secure |

**Inbox affordances:** header link to Langfuse **traces** list, **session** link per conversation (`conversationId`), **View trace** on agent replies (and on the triggering customer message when there is no reply). **CRM:** optional **Langfuse Session URL** on the contact (`contact.langfuse_session_url`) after the first turn — staff jump from HighLevel to the session without opening `/developers`.

**Trade-offs:** Reviewers need a Langfuse login; trace pages are not anonymous. Session URL is written once per conversation (last thread wins if a contact has multiple conversations). URL-type fields may render as plain text in HighLevel.

## Open product questions

- **Complaints and insurance:** some flows still escalate straight to handover; whether they must search KB first is undecided.
- **Post-handover transcript:** hard disconnect vs passive mute for inbox completeness.