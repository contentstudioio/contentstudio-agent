---
name: contentstudio-posting
description: Use when the user wants to create, schedule, draft, edit, delete, or approve a ContentStudio social media post; browse workspaces, connected social accounts, or content categories; check optimal posting times; view or change an account's posting queue; or upload media for a post. Triggers on requests like "post this to Instagram", "schedule a tweet for tomorrow at 9am", "what accounts are connected", "approve this post", "delete that draft", "add a comment on this post".
---

# ContentStudio Posting

## Overview

Publish and manage social media posts through the ContentStudio MCP server's core/publishing/media tools: `validate_token`, `fetch_workspaces`, `fetch_social_accounts`, `fetch_content_categories`, `fetch_posts`, `create_post`, `update_post`, `delete_post`, `fetch_approval_workflows`, `approve_post`, `fetch_comments`, `add_comment`, `list_facebook_text_backgrounds`, `fetch_optimal_times`, `fetch_media`, `upload_media`, and the posting queue tools `get_account_queue`, `update_account_queue`, `remove_account_queue_slot`.

## Required Inputs Before Acting

Never invent a `workspace_id`, account ID, `post_id`, or scheduled timestamp. Every ID used in a tool call must come from either the user's own message or a prior tool result in this conversation.

1. **Workspace** — if the user hasn't named one and only one workspace exists in context, use it silently. If more than one workspace could match, call `fetch_workspaces` and ask the user to pick.
2. **Accounts** — call `fetch_social_accounts` with the resolved `workspace_id` to resolve platform names ("my Instagram") to actual account IDs. Never guess an account ID from a platform name alone.
3. **Content category / campaign / labels** — only resolve these via `fetch_content_categories` (or `discover`/`execute_read` from the `contentstudio-analytics-inbox` skill for labels/campaigns) if the user mentions them; do not add them by default.

## Workflow

### Creating or scheduling a post

1. Resolve workspace and account IDs (see above).
2. If the user wants help with timing and hasn't specified one, call `fetch_optimal_times` before assuming a schedule.
3. If attaching local media, call `upload_media` first and use the returned media reference in `create_post`.
4. Determine `publish_type` from the user's intent — `draft`, `schedule`, `queue`, or immediate publish. If ambiguous ("post this" with no timing), ask rather than guessing between "now" and "draft."
5. Call `create_post` with the resolved workspace/account IDs, content, media, and publish settings.
6. If the workspace uses approvals, mention that the post may need review and offer to check `fetch_approval_workflows`.

### Posting queue

Each account has a weekly schedule of time slots; a post created with `publish_type` `queued` takes the next free slot.

1. `get_account_queue` with `view: "slots"` shows the schedule; `view: "next_slot"` shows when the next queued post would go out. Use the account ID from `fetch_social_accounts`.
2. `update_account_queue` with `action: "add_slot"` adds one slot (`day`, `time`); `action: "replace"` replaces the whole week (`days`). `remove_account_queue_slot` removes one slot.
3. Every change re-times the account's queued posts. Confirm the change with the user first, and confirm before removing a slot.

### Editing or removing a post

1. Resolve the `post_id` from `fetch_posts` if the user describes the post rather than naming an ID directly.
2. Use `update_post` for edits. `update_post` and `create_post` are not idempotent — do not retry silently on ambiguous failures; report the error back to the user.
3. `delete_post` is destructive and irreversible. Always confirm the specific post (content/date) with the user before calling it.

### Approvals and comments

1. Use `fetch_approval_workflows` to see pending approvals, then `approve_post` with an explicit `action` (`approve`/`reject`) the user has stated.
2. Use `fetch_comments`/`add_comment` for engagement on a post's own comment thread (distinct from inbox comment moderation, which lives in the `contentstudio-analytics-inbox` skill).

## Output Format

Confirm outcomes concretely and briefly: what was created/changed, the resulting `post_id`, its status (draft/scheduled/published/pending approval), and the scheduled time if any. Do not dump raw tool JSON at the user — summarize it in plain language, and only show raw fields if the user asks for them.

## When to Ask Instead of Acting

- More than one workspace or account plausibly matches a vague reference ("my page").
- The requested publish time is ambiguous (no date, ambiguous timezone).
- The action is destructive (`delete_post`) and the target wasn't unambiguously identified by the user.
- The user asks to post to a platform with no connected account in `fetch_social_accounts` — report this rather than attempting the call.
