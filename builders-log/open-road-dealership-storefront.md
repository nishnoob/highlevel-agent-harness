# Open Road Dealership storefront

## Goal

Replace the Phase 1 **Open Road Car Rentals** landing on `/` with a single continuous **Open Road Dealership** page: hero, six vehicle cards from static JSON, why-us, showroom, and footer. All CTAs open the existing HighLevel embedded widget via `window.leadConnector.chatWidget.openWidget()`.

## What shipped

- **Inventory:** [`src/data/inventory.json`](../src/data/inventory.json) (verbatim assignment JSON) and [`src/data/inventory.ts`](../src/data/inventory.ts) types/helpers.
- **Images:** Six Wikimedia photos under [`public/images/cars/`](../public/images/cars/) (`ORD-001` … `ORD-006`).
- **Chat:** [`src/lib/chat-widget.ts`](../src/lib/chat-widget.ts), [`src/hooks/use-chat-widget.ts`](../src/hooks/use-chat-widget.ts), [`src/components/dealership/chat-button.tsx`](../src/components/dealership/chat-button.tsx). CTAs render only when `NEXT_PUBLIC_HIGHLEVEL_WIDGET_ID` is set; buttons stay disabled until `LC_chatWidgetLoaded` (or `leadConnector.chatWidget` appears).
- **Widget loader:** Unchanged `next/script` embed in [`src/app/page.tsx`](../src/app/page.tsx).
- **Sections:** [`src/components/dealership/*`](../src/components/dealership/) composed from client [`page.tsx`](../src/app/page.tsx) only (`"use client"` boundary per project convention).

## Widget prefill

HighLevel’s documented public API exposes `openWidget`, `closeWidget`, `isActive`, and `localizeWidget` only. There is no supported prefill for vehicle enquiry text; enquiry buttons open the widget like generic “Chat with us” buttons. `ChatButton` accepts an optional `context` prop for a future API.

## Left unchanged

- `/developers` control panel and agent harness.
- `DEFAULT_SYSTEM_PROMPT` in `src/lib/llm/catalog.ts` still describes car **rentals** (update separately if the agent should speak as the dealership).