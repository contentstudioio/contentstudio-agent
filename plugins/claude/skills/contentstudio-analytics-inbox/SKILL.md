---
name: contentstudio-analytics-inbox
description: Use when the user asks about social media performance/analytics (impressions, engagement, top posts) across Facebook, Instagram, YouTube, Pinterest, LinkedIn, GMB, TikTok, or Twitter/X, or wants to triage the unified ContentStudio inbox — comments, messages, reviews, tags — or asks how the inbox was handled (reply times, who replied, waiting conversations, the inbox report). Triggers on requests like "show me my top Instagram posts this month", "how did that tweet perform", "reply to this comment", "hide that review", "what's new in my inbox", "tag this conversation", "how fast do we reply", "email me the inbox report every Monday".
---

# ContentStudio Analytics & Inbox

## Overview

Analytics and the inbox (items, messages, comments, reviews, tags and the inbox report) are not pre-declared tools — they are reached through the ContentStudio MCP server's `discover` / `execute_read` / `execute_write` tools, which search and run against a generated operation map.

## Workflow

1. **Always call `discover` first.** Never guess an operation name or its parameters — `discover({ query: "..." })` (optionally with `toolset: "analytics"` or `toolset: "inbox"`) returns the real operation names, HTTP methods, descriptions, and parameter shapes. Guessing an unmapped operation name will fail.
2. **Resolve IDs the same way as posting** — `workspace_id` and platform/account identifiers must come from the user or from `fetch_workspaces`/`fetch_social_accounts` (in the `contentstudio-posting` skill), never invented.
3. **Read operations** (analytics reports, post/pin/tweet detail, inbox item/message/comment/review/tag listings) — call `execute_read({ operation, params })` with the exact operation name `discover` returned.
4. **Write operations** (inbox reply, hide/unhide, like/unlike, delete, bookmark, tag CRUD/merge, bulk status update) — call `execute_write({ operation, params })`. Confirm with the user before any destructive-sounding operation (delete, hide, unhide, unlike) unless they already explicitly asked for that exact action.
5. If `discover` returns no good match, say so — do not fall back to a pre-declared tool that does something different, and do not fabricate a plausible-looking operation name.

## Typical Analytics Requests

- Date range and platform are required for most analytics reports — ask if the user gives neither ("how's my page doing" with no timeframe or platform).
- Prefer the platform's own top-posts operations discovered via `discover` over trying to compute rankings yourself from raw list data.
- Summarize results as compact tables or short prose, not nested raw JSON.

## Typical Inbox Requests

- "What's in my inbox" → discover the items/summary listing, not a full raw dump of every field.
- Replying to a comment or message is a write operation — confirm the reply text with the user before sending if they only described the gist.
- Merging or deleting tags affects the whole workspace, not just one item — confirm scope before calling.

## Inbox Report Requests

- Numbers (reply times, replies sent, waiting, closed, per channel or team member) → `get_inbox_report`. Without dates it covers the last 30 days. Durations are in seconds: say "32 minutes", not 1920. A null is "nothing to measure", not zero.
- A conversation counts for the member it is assigned to; a reply counts for the member who sent it. Auto replies and replies from other apps have rows of their own, so do not add them to a person.
- A file → `create_inbox_report_pdf` returns an id at once; check `get_inbox_report_pdf` until `status` is `completed`, then give `export_url`.
- A recurring email → `create_inbox_report_schedule` (weekly or monthly). `email_list` sends real mail and `run_inbox_report_schedule` sends it immediately — confirm the recipients first.

## Output Format

Lead with a short plain-language summary (what the numbers show, or what's pending in the inbox), not the raw tool response. Offer to show underlying detail only if asked.
