# Changelog

## Unreleased

- **Inbox report** — three commands over the new `/inbox/reports` and
  `/inbox/report-schedules` endpoints: `inbox:report` (the numbers, per channel
  and team member), `inbox:report-pdf <list|get|create|retry|delete>` (`--wait`
  polls until the download URL is there) and `inbox:report-schedule
  <list|get|create|update|pause|resume|run|delete>` (weekly or monthly email).
  Changes are sent once, never retried, so nobody is emailed twice.
- Claude Code plugin skill: how to answer inbox report questions.
- **Client approval by personal link:**
  - `planner-share-links:send-invitations --links-only` makes each client's personal
    link without emailing it, and the answer lists the links and the posts now
    waiting. Clients asked before stay asked.
  - `planner-share-links:change-approver` replaces, emails again or removes one
    client's personal link.
  - `planner-share-links:get` shows each client's progress, and the lists say
    "Clients asked" instead of "Pending invites": the count includes clients who answered.
  - `posts:create` / `posts:update` send `approve_option` only when `--approve-option` is
    given, so adding a teammate to a post waiting for a client keeps its rule.

## 1.6.2 — YouTube competitors, hosted MCP server in the Claude Code and Codex plugins

- `competitors:search`, `competitor-reports:create` / `update` and
  `competitors:compare` accept `youtube`.
- `competitors:compare` offers every comparison the API has (13 Facebook,
  11 Instagram, 11 YouTube, up from 7) and refuses a metric the platform does
  not offer before calling. New flags: `--platform-id`, `--hashtag`,
  `--sort-order`, `--limit`, `--media-type` and `--media-product-type`.
- Every single-post lookup takes `--timezone`.
- Claude Code plugin: installing from the marketplace no longer fails with
  "conflicting manifests", and the plugin now connects the hosted MCP server
  (`mcpServers` → `./mcp.json`). Codex installs from the same marketplace with
  the skill and the server (`.codex-plugin/plugin.json`).
- Gemini CLI extension manifest (`gemini-extension.json`).
- Every plugin manifest, the marketplace entry and the skill now carry the
  package version, so existing plugin installs pick up these changes.

## 1.6.1 — file uploads send a Content-Length (2026-12-02)

- `media:upload --file`, `inbox:send --file` and `inbox:comment-add --attachment`
  now send the multipart body with a `Content-Length` instead of chunked.
  The streamed file had no known length, so the server had to hold it before
  it could check the storage left; until the server fix of 2 December every
  `media:upload --file` failed with 400 "Unable to upload media file." (CONT-5036).

## 1.6.0 — GPT Image 2.5 (Flare and Sunburst)

- `images:generate --background <auto|opaque|transparent>` sends `image_background`.
  Only `gpt-image-2.5-flare` and `gpt-image-2.5-sunburst` honor it; other models ignore it.
- New image models `gpt-image-2.5-flare` (3 credits per image) and
  `gpt-image-2.5-sunburst` (5). Both generate and edit (`--image-url`).
- `images:models` now renders the server's per-model entries (`credits_per_image`,
  supported backgrounds) instead of printing `[object Object]`.

## 1.6.0 — content categories, approval workflows, planner share links, AI video (2026-09-17)

The public API gained five surfaces; the CLI mirrors all of them.

- **Content categories** — `categories:get` / `create` / `update` / `delete` /
  `shuffle`, plus a `category-slots:` group (`list` / `next` / `create` /
  `update` / `delete`). `categories:get` inlines `slots[]`, so reading one
  category is one call. `--hour` / `--minute` are sent as JSON integers: the
  backend normalises noon with a strict `hour === 12` comparison that a string
  slips past, persisting an hour the scheduler cannot match.
- **Approval workflows** — `approval-workflows:get` / `create` / `update` /
  `delete` / `duplicate` / `set-default` / `remove-default`, plus
  `approval-workflows:cascade-job` to poll the background re-application.
  `--confirmed` on update and `--force` on delete both answer 202 with a
  `cascade_job_id`. Every command in the group, the pre-existing
  `approval-workflows:list` included, needs the `manage_workflow` permission.
- **Planner share links** — `planner-share-links:list` / `get` / `create` /
  `update` / `delete` / `send-invitations` / `activity`. Named apart from the
  analytics `share-links:*` group on purpose: these share posts, those share a
  dashboard. `<link_id>` is the record id, not the public slug.
- **`posts:get <post_id>`** — read one post; the payload matches that post's
  `posts:list` row.
- **Repeating posts** — `--repeat-type` / `--repeat-times` / `--repeat-gap` on
  `posts:create` and `posts:update`, sent as `scheduling.repeat` with the
  `enabled: true` the backend requires. Gated to `--publish-type scheduled`;
  the backend also accepts repeat on `now`, but `now` is not a publish type the
  apps expose. Repeat is never inherited on update, so a read-modify-write
  cannot re-spawn a series.
- **`workspaces:limits`** — plan entitlement and remaining usage in one live
  (uncached) call, worth running before a batch. Every entry now carries
  `scope` (`account` figures are shared across every workspace on the account,
  `workspace` ones are not), `is_unlimited` / `is_on_plan` (a null `limit`
  alone cannot tell "unlimited" from "not on this plan"), `unit`, `period` and
  `resets_at`. The body no longer carries `rate_limit` (now the
  `X-RateLimit-*` response headers) or `cache`.
- SKILL.md documents the 400-on-`posts:*` / 422-everywhere-else quirk: branch on
  `error.response.error_code`, not on the status code.
- SKILL.md now instructs agents to ASK which "share link" a user means —
  planner (posts, for client comment/approval) or analytics (a live dashboard)
  — instead of guessing between the two identically-named features.

### Facebook Page Insights deprecation

Meta removed several Page Insights metrics on 2025-11-15 with no replacement,
so the endpoints built on them are gone rather than answering with zeros.
See https://developers.facebook.com/docs/platforminsights/page/deprecated-metrics

Removed (3 commands):

- `analytics:facebook-active-users` — `page_fans_online` no longer exists in the
  Page Insights API at all.
- `analytics:facebook-demographics` and
  `analytics:facebook-demographics-overview` — `page_fans_gender_age` was
  removed with no replacement, and location moved to `audience-location`.

Changed:

- `analytics:facebook-audience-location` now returns country and city only, and
  accepts `--country` (ISO 3166-1 alpha-2) to narrow the city list.
  `available_countries` in the response lists the codes on offer. It reads the
  renamed `page_follows_country` / `page_follows_city` metrics.
- `analytics:instagram-country-city` accepts the same `--country` filter, with
  the country per city derived from the city label.

Note: both platforms cap these breakdowns at the top 45 entries, so per-country
city counts do not sum to that country's follower total.

### AI Video support

8 new commands under the `ai-video:` namespace, wrapping the ContentStudio
public API v1 AI video endpoints.

- `ai-video:tools` / `ai-video:models` — read-only catalogs (flat responses,
  no pagination).
- `ai-video:estimate` — real credit/time estimate; nothing submitted or
  charged, no `--dry-run` needed.
- `ai-video:generate` — submit an async text/image/reference-to-video job
  (`--image-url` and `--reference-image-url` are mutually exclusive;
  `--use-brand` resolves brand assets server-side, no `--brand-id`).
- `ai-video:run-tool <tool_key>` — `motion-control` / `lip-sync` /
  `talking-avatar`, each with a locally-validated required input pair.
- `ai-video:jobs` (paginated) / `ai-video:job <job_id>` / `ai-video:cancel-job
  <job_id>` — track and cancel jobs submitted through this API.
- `ai-video:generate`, `ai-video:run-tool`, and `ai-video:cancel-job` all
  support `--dry-run` and are on the SKILL.md mutating-confirmation list.

## 1.5.0 — AI image generation

The public API gained an AI image surface, so the CLI and the agent skill cover
it: five endpoints under `/workspaces/{w}/ai/...`, wrapped as an `images:*`
command group. Generation is synchronous and every success returns a `media_id`
that `posts:create --media-id` takes unchanged — prompt to scheduled post in two
commands.

### Discovery

- `images:tools` — the image tools this API can invoke, with each one's required
  inputs and its control options. An empty list means the catalogue is
  temporarily unreachable, not that the workspace has no tools.
- `images:models` — the model identifiers `images:generate` accepts. A curated
  list, narrower than the models the web app offers.
- `images:brand` — `{configured, enabled}`: whether `--use-brand` will apply
  anything. Status only; brand content is never returned, and there is no brand
  CRUD on this API.

### Generation

- `images:generate -p "<prompt>"` — prompt → image, saved to the media library.
  Flags: `--model`, `--dimensions` (`square`, `square_hd`, `portrait_4_5`,
  `landscape_16_9`), `--use-brand`, `--enhance-prompt` / `--no-enhance-prompt`.
- `images:generate -p "<edit>" --image-url <url>` — edit an existing image
  instead. The prompt describes the change. `--dimensions` does not apply on this
  path (the source geometry wins) and `brand_applied` is always `false`.
- One command per dedicated tool: `images:product-image`, `images:headshot`,
  `images:face-swap`, `images:outfit-swap`, `images:upscale`,
  `images:remove-background`. Flag names mirror the API's field names
  (`--target-image-url`, `--face-image-url`, `--product-image-url`, …).
- `images:tool <tool_key> --body '<json>'` — any tool the API exposes, with its
  full control set. This is how `image-to-image`'s `style`, `image_resolution`,
  `image_quality`, multiple `attachments` and `reference_image_urls` are reached,
  and it keeps working when a tool is added upstream without a CLI release.

All of them take `--dry-run`, `--json` and `--timeout <seconds>`.

### Notes

- **`media_id` is the durable handle; `url` is not.** `url` is for previews and
  for chaining one tool into the next. A `url` returned alongside a
  `persist_error` is a temporary provider link — the image was generated *and
  charged* but not saved, so `media_id` is `null`. Human mode warns about this
  explicitly; `media_storage_full` says retrying will fail the same way.
- **The generating calls do not auto-retry.** Everywhere else the client retries
  `429`/`5xx` twice; here it does not, because these POSTs are billable and not
  idempotent and a retry can consume a second image credit. The three discovery
  commands retry normally.
- **Timeout is 150s, above the server's own 120s deadline**, so a slow model
  surfaces as the API's `AI_SERVICE_TIMEOUT` (which names the cause and costs no
  image credits) rather than an opaque local abort. `--timeout <seconds>`
  overrides it.
- **Error codes are mapped to typed errors with actionable hints**, because the
  bare HTTP mapping was actively misleading: exhausted image credits are a `403`,
  which would otherwise read as an `AuthError` and send an agent into an
  `auth:login` loop that can never help. New `CreditLimitError` (exit code 8) for
  `IMAGE_CREDIT_LIMIT_EXCEEDED`; `CONTENT_BLOCKED` and `IMAGE_INPUT_REJECTED`
  render as `ValidationError` with distinct copy (rephrase the prompt vs. fix the
  image URL); `TOOL_NOT_FOUND` points at `images:tools`; `RATE_LIMIT_EXCEEDED`
  says the bucket is 30/min and shared with the app's own AI usage. A `403` with
  no `error_code` is a membership / API-request-credit problem and stays an
  `AuthError`.
- **Input URLs are validated client-side** for the `http(s)` scheme and the 2048
  character cap, as are the 1000-character `--prompt` / `--instructions` limits
  and the `--dimensions` presets — a rejected call still costs an API request
  credit, and a local path is a typo rather than a decision.
- Every URL passed in is downloaded by the image service, so it must be publicly
  reachable. The CLI's error text points at `media:upload --file` for local files.
- Video tools (`image-to-video`, `motion-control`, `lip-sync`,
  `talking-avatar`) are not exposed on this API and answer `TOOL_NOT_FOUND`.
- `buildClient` now takes optional `ClientOpts`, which is how the image group
  raises the timeout and switches retries off. No change for existing callers.
- README gained an **AI Images** section; SKILL.md gained an **AI images**
  command reference and a generate-then-publish recipe.
- `images:tools` shows the command and flags to run each tool with, plus each
  control's allowed options. It deliberately does **not** print the
  descriptor's `inputs[].name`: those are the underlying tool's slot names
  (`image`, `target_image`, `product`), neither wire fields nor flags, so
  printing them pointed readers at flags that do not exist. The footer says
  outright that a control with no matching flag cannot be sent — `upscale`
  advertises `model` and `upscale_factor`, and the API's tool payload accepts
  neither, the same way `accepts_instructions` on `headshot` / `face-swap` is
  unreachable when only `product-image` declares `instructions`.

## 1.4.1 — Clearer reporting help, and a guard on competitor ids

No behaviour change to any working command; this is about the two mistakes the
command names invite.

- **A "competitor report" is a saved set, not a document.** `competitor-reports:create`
  now says so in `--help`, and points at the command that does produce a PDF.
  `competitor-reports:get` says the same, and that `--wait` belongs to `reports:get`.
- **`reports:generate --help`** names the command that yields the URL
  (`reports:get <id> --wait`) instead of only saying "poll", and states that the
  competitor types take `--competitor-report-id` rather than `--accounts`.
- **`--competitors` now rejects a competitor-set id.** A set id is a 24-character
  hex ObjectId; a real page id is numeric. Passing the former created a competitor
  the network had never heard of, which surfaced minutes later as state `Failed`
  with nothing explaining why. It is refused at entry, naming the fix.
- **`share-links:create --help`** distinguishes a live shared dashboard from a
  generated PDF.

## 1.4.0 — Bluesky and Threads analytics, competitor reports are generatable

### Bluesky and Threads analytics (26 commands)

The `analytics:` namespace covered eight networks and stopped there; both newer
platforms had none, despite the API serving them. Added one command per endpoint,
same shape as every other platform:

- **`analytics:bluesky-*` (10)** — `summary`, `audience-growth`, `engagement`,
  `publishing-behaviour`, `top-posts`, `sorted-top-posts`, `post`,
  `posts-per-days`, `hashtags`, `capabilities`.
- **`analytics:threads-*` (16)** — the same, plus `activity` (the true per-day
  account series, distinct from engagement-by-publish-date), `posts-per-hours`,
  `topic-tags` (Meta's curated tags, counted separately from hashtags),
  `demographics`, `audience-location` and `ai-insights`.

Neither network publishes impressions or reach, so neither has the exposure
endpoints the older platforms do. That is the whole surface, not a subset.

### Competitor reports are generatable

`reports:generate` gains **`--competitor-report-id`**, required for the
`facebook_competitor` and `instagram_competitor` types. Those are built from a
saved competitor set (see `competitor-reports:list`) rather than from connected
accounts, and 1.3.0 shipped them as generatable types with no way to name the
set — the id had to go somewhere, `--accounts` was the natural guess, and it was
dropped silently: the call returned 202 and the report failed minutes later with
"Combined report generation failed". The CLI now refuses that up front and names
the flag.

Requires the matching API change (`competitor_report_id` on the report-generate
request). Against an older API the field is ignored and competitor reports still
fail, so upgrade the CLI only once that has shipped.

## 1.3.0 — Analytics: reports, schedules, share links, competitors, ads

### Reports, schedules and share links

Three new command groups, all under the analytics umbrella:

- **`reports:*` (6)** — `options`, `generate`, `get`, `list`, `retry`, `delete`.
  Generation is asynchronous: `reports:generate` returns an id immediately and
  `reports:get <id> --wait` polls until the download URL is ready.
- **`report-schedules:*` (7)** — `create`, `list`, `get`, `pause`, `resume`,
  `run`, `delete`. Recurring email delivery; `pause` is reversible and `run`
  sends one immediately without disturbing the schedule.
- **`share-links:*` (6)** — `create`, `list`, `get`, `enable`, `disable`,
  `delete`. Client-facing links that need no ContentStudio account, optionally
  password-protected and pinned to a fixed date range. `disable` revokes a link
  without deleting it, so the URL can be restored rather than reissued.

### Competitor benchmarking

- **`competitors:search`** to find a page to track, **`competitor-reports:*`**
  (`create`, `list`, `get`, `update`, `delete`) to manage a saved set, and
  **`competitors:compare`** for the comparison numbers.
  `competitor-reports:update` replaces the whole competitor set rather than
  merging into it.

### Ads analytics support

34 more commands under the `analytics:` namespace, tracking the public API's ads
surface (added after the analytics work below):

- **Meta Ads (11)** and **Google Ads (17)** — summary, performance over time /
  by level / by placement / by type, campaigns, ad sets, ad groups, ads,
  keywords, search terms, shopping, the four Google conversion reports,
  demographics, ad-account listing, and `ai-insights` on both. These take
  `--account-id` (an ad account) rather than `--platform-id`.
- **Campaigns & Labels (5)** — summary, breakdown, insights-breakdown, posts and
  top-posts. The only POST analytics commands: their filters are lists, so
  `--campaigns`, `--labels` and the per-network `--*-accounts` flags repeat.
- **YouTube publishing-behaviour** — the one social endpoint added since.

`analytics:*-accounts` is how you find an ad account id; every other ads command
needs one. Still read-only, still one command per endpoint.

### Analytics support

99 new commands under the `analytics:` namespace, one per ContentStudio
public API v1 analytics endpoint, across Facebook, Instagram, YouTube,
Pinterest, LinkedIn, Google Business Profile, TikTok, and Twitter/X.

- Date-range reports (`--platform-id`, `--start-date`, `--end-date`, plus
  per-command optional filters like `--order-by`, `--media-type`,
  `--hashtags`, `--limit`/`--offset`).
- Single-item lookups (`*-single-post`, `*-single-pin`, `*-single-tweet`,
  `*-single-video`) taking `--platform-id` + `--post-id`.
- AI insights commands (`*-ai-insights`) taking `--type` and `--language`.
- All read-only GETs — no `--dry-run` (mutating commands only).
- SKILL.md documents the full command reference and the
  `ANALYTICS_UPSTREAM_ERROR` response shape.

### Instagram trial reels, per-platform overrides, `id` field rename, `platform_overrides` rename

- `posts:create` / `posts:update`: added `--instagram-trial-reel` (boolean) and
  `--instagram-trial-reel-graduation SS_PERFORMANCE|MANUAL` →
  `instagram_options.trial_reel.{enabled,graduation_strategy}`. Publishes an
  Instagram trial reel (shown to non-followers first). Requires
  `--post-type reel` exactly plus a video; rejected (422) together with
  `--instagram-collaborator` — the CLI now guards this locally as well.
- `posts:create` / `posts:update`: added `--platform-overrides '<json>'` →
  top-level `platform_overrides`, a per-platform content-override object
  (`text`/`post_type` merge independently with the common content; `media`
  is all-or-nothing per platform). Field was renamed from `overrides` to
  `platform_overrides` to match a pre-release backend contract fix — no
  compatibility shim needed since neither side has shipped yet.
- **Breaking (mirrors a backend Public API v1 change):** all Public API v1
  responses now return the primary identifier as `id` instead of `_id`
  (accounts, media, workspaces, team members, campaigns, approval workflows,
  labels, comments, content categories, posts and their nested
  `labels[]`/`folder`/`accounts[]`). `member_id` on team members is unaffected
  — it remains a distinct field. CLI output formatting and docs now read
  `id` first, falling back to `_id` for compatibility with any cached/older
  responses.

## 1.2.0 — Best time to post

### `scheduling:best-times`

The scheduling optimiser is now part of the ContentStudio public API, so the CLI
and the agent skill cover it. One new command wrapping
`POST /workspaces/{w}/scheduling/optimal-times`.

`scheduling:best-times` analyses the historical performance of the workspace's
connected accounts and returns ranked posting **slots** — a weekday and an hour,
best-first — both pooled across accounts (`global`) and per account
(`individual`).

Flags:

- `--account <platform>:<account_id>` (repeatable) — restrict the analysis.
  Both halves come from a single `accounts:list` row (its `platform` and `_id`),
  because the API needs the platform as the entity `type`. Omit the flag to
  analyse every connected account.
- `--entities '<json>'` — the full entity array, for a different slot count per
  account: `[{"id":"<id>","type":"facebook","slots":3}]`. Mutually exclusive
  with `--account`.
- `--global-slots <n>` / `--per-account-slots <n>` — how many recommendations
  come back (1–24; API defaults 5 and 3).

Notes:

- **Times are always in the workspace timezone**, echoed as `meta.timezone`;
  the endpoint takes no timezone parameter. That is the same clock
  `posts:create --scheduled-at` writes against, so a slot can be scheduled
  as-is — converting it to UTC first would move the post.
- The response is not the usual `{status, message, data}` envelope, so the API
  wrapper normalises `{meta, global, individual}` into the CLI's standard
  `{ok, data}` shape like every other command.
- A workspace with too little history still returns HTTP 200: the accounts that
  could not be analysed come back in `meta.missing_entities` and `global` may be
  `null`. That is a successful read, not an error. Accounts in
  `meta.ai_fallback_entities` are estimates rather than measurements, and the
  human-mode output labels them as such.
- Slot counts and the `<platform>:<account_id>` form are validated client-side,
  so a bad call fails immediately with a `ConfigError` rather than a round-trip.
- Read-only, so there is no `--dry-run` — matching `inbox:list`, the CLI's other
  POST-with-a-body read.
- Human mode renders the pooled and per-account recommendations as tables
  (rank, day, date, time, score, platform breakdown), with the hour formatted as
  a clock time (the API returns it as a bare string, e.g. `"14"`).

### Corrected `--scheduled-at` timezone documentation

`posts:create` / `posts:update` `-s / --scheduled-at` was documented as UTC. The
API actually interprets the timestamp as **workspace-local wall-clock time**, so
the help text, SKILL.md and the README now say so. No behaviour change — the CLI
sends the same string it always did; only the documentation was wrong, and it
would have caused posts scheduled from `scheduling:best-times` slots to land at
the wrong hour.

## 1.1.1 — documentation wording

- Reworded the Social Inbox sections of SKILL.md and the README, the inbox
  `--help` text, and the `ConflictError` hint for clarity and consistency.
- No CLI behaviour changes.

## 1.1.0 — Social Inbox support, posts:update, and approval workflows

### Social Inbox

The inbox endpoints are now part of the ContentStudio public API, so the CLI and
the agent skill cover them. 30 new commands under the `inbox:` namespace.

**Reading** — `inbox:list` (search across conversations, commented posts, and
reviews), `inbox:summary` (counts per bucket), `inbox:messages`, `inbox:comments`,
`inbox:notes`, `inbox:bookmarks`, `inbox:contact`, `inbox:tags`.

**Replying** — `inbox:send` (DM, with optional attachment), `inbox:comment-add`
(comment, threaded reply, or Facebook private reply), `inbox:review-reply`,
`inbox:note-add`. All accept `--idempotency-key` where the API supports it.

**Triage** — `inbox:mark-read`, `inbox:update` (bulk done/pending, archive,
assign), `inbox:star` / `inbox:unstar`, `inbox:contact-update`.

**Moderation** — `inbox:comment-hide` / `-unhide`, `inbox:comment-like` /
`-unlike`, `inbox:comment-delete`, `inbox:message-delete`,
`inbox:review-reply-delete`.

**Tags** — `inbox:tag-create`, `-update`, `-delete` (bulk), `-merge`, `-attach`,
`-detach`.

**Identifiers.** Inbox commands take their id from `element_details` on each
`inbox:list` row: `element_details.element_id` for element-scoped commands,
conversations, notes and bookmarks, and `element_details.post_id` for post
comments. SKILL.md and the README both lead with this.

Notes:

- Inbox responses are normalised into the CLI's standard envelope, so `--json`
  output keeps the same `{ok, data, pagination}` shape as every other command.
  Each endpoint's collection (`elements`, `messages`, `comments`, `tags`,
  `contact`, `element_counts`) and its paginator fields are mapped onto that
  envelope by the inbox wrappers.
- Human-mode tables map to the inbox response fields: `platform` on a list row,
  `last_message.message` for a conversation and `last_comment.message` for a
  post, and the sender from `from[0]` (falling back to `first_name` /
  `last_name` when `name` is empty). `inbox:list` also shows an UNREAD column.
- `inbox:notes` and `inbox:bookmarks` accept `--page` / `--limit` and return a
  `pagination` block.
- Inbox tag colors are hex values, e.g. `#33aa55`.
- Post-comment paging counts top-level threads (`total_threads`) rather than
  every comment, so page counts reflect threads.
- API limits are validated client-side so an invalid call fails immediately
  with a `ConfigError` rather than a round-trip: `--limit` ≤ 200 on every inbox
  list, ≤ 100 elements per `inbox:update`, tag names ≤ 50 chars, and exactly
  one operation per `inbox:update` (`--status`, `--archived` and `--assigned`
  are mutually exclusive).
- `inbox:update` understands HTTP `207` partial success: when the response
  carries `missing_ids`, the CLI warns and names the elements it could not
  update rather than reporting the whole batch as applied.
- New `ConflictError` (HTTP 409, exit code 7), used for duplicate resources and
  for sends whose delivery outcome is undetermined. It carries a hint to verify
  before retrying, and SKILL.md tells the agent to read the conversation back
  rather than resending automatically.
- `inbox:contact-update` documents its scope: a contact is a person, not a
  per-element attribute, so the update applies to every element for that
  contact on that account. The command reports `updated_count`.
- `inbox:send` and `inbox:comment-add` report the outcome from the response:
  `sent_comment.resource_type` distinguishes a comment from a private reply, and
  `sent_message.id_status: "unavailable"` is surfaced as a note that delivery
  could not be confirmed by id.
- SKILL.md documents that `inbox:comments` nests replies under each thread's
  `children` and pages by threads, and that `inbox:contact` returns end-customer
  contact details (email, phone) that should be handled with care.
- Note for agents: inbox pages are capped at 200 items, so SKILL.md directs
  paging through `--page` rather than raising `--limit` past that.
- Every inbox write supports `--dry-run`, and the preview now percent-encodes
  path segments so it shows the URL that would actually be requested — element
  refs can contain `:` and `/`.
- Inbox lists page with `--limit` / `--page` (the API's own parameter names);
  `--per-page` is accepted as an alias so the existing pagination guidance holds.
- SKILL.md flags inbox writes as customer-facing: they publish to a real person
  with no undo, so the agent must preview and get approval before sending.
- Internal: `Client` gained a `patch()` method (three inbox endpoints use PATCH;
  the client had no PATCH support at all). Inbox responses are unwrapped by
  dedicated helpers rather than the generic `data` unwrapper. `emitDryRun` /
  `parseJsonOption` moved from `commands/crud.ts` into `cliCtx.ts` so both
  modules share one copy.
- Removed SKILL.md's trailing `## Version` section; the frontmatter `version:`
  field is the single source of truth.

### posts:update, approval workflows, LinkedIn polls & collaborators

- New `accounts:remove <account_id>` command — `DELETE /workspaces/{w}/accounts/{account_id}` disconnects a social account (`account_id` is the account's `_id` from `accounts:list`). Requires the `save_social` permission (403 otherwise); 404 when the account isn't found, 422 when removal fails. Carries `--dry-run` like the other mutating commands.
- New `posts:update <post_id>` command — PUTs `/workspaces/{w}/posts/{post_id}` with the **same body/flags** as `posts:create` (shared option set + body builder). The backend rejects the update (422) once the post is `published` or `processing`.
- New `approval-workflows:list` command (GET `/workspaces/{w}/approval-workflows`) — lists `{ _id, name, is_default, levels[] }`; use `_id` as `--approval-workflow-id`.
- `posts:create` / `posts:update` new shortcut flags:
  - `--linkedin-options '<json>'` → `linkedin_options` (title + poll; poll needs `--post-type poll` and text-only content).
  - `--facebook-collaborator` (repeatable, max 10) → `facebook_options.collaborators`; `--instagram-collaborator` (repeatable, max 3) → `instagram_options.collaborators`.
  - `--approval-workflow-id` + `--approval-workflow-notes` → attach a workflow (`approval_workflow.workflow_id`); `--approval-workflow-action restart|resume|renotify_current|keep|remove` → mutate an attached workflow (update only). Mutually exclusive with `--approver`, and exactly one of id/action.
  - `--post-type` now documents `poll` (carousel is auto-derived by the backend from `post_type=carousel` + 2+ images).
- `posts:list` now surfaces `linkedin_options` and `approval_workflow` per post in the `--json` output.

## 1.0.10 — propagate platform-name metadata to the npm package

- Release-only bump. The `package.json`/`plugin.json` description + keywords were updated to include Threads, Tumblr, and Bluesky *after* `1.0.9` had already been published to npm, so npm's `1.0.9` carried the old description and the follow-up deploy failed (`403`, can't republish an existing version). This bump ships the corrected package metadata to npm.
- No CLI source or SKILL.md content changes beyond the version bump.

## 1.0.9 — add Threads, Tumblr, and Bluesky to the skill description

- SKILL.md: the `description` now lists Threads, Tumblr, and Bluesky alongside the existing platforms. The CLI already supports connecting these (`accounts:connect threads`, `accounts:connect tumblr`, `accounts:add-bluesky`), but the one-line summary had drifted and only advertised the original headline set.
- No CLI source changes — platform support is unchanged; this only corrects the skill's discoverability/summary text.

## 1.0.8 — document env-var authentication for headless/agent runtimes

- SKILL.md: the Authentication section now documents **two** auth paths — `auth:login --api-key` (interactive, config file) and `export CONTENTSTUDIO_API_KEY` (headless / agent runtimes, env var). The env var takes precedence over the config file.
- Added a headless-deployment note: a shell `export` does not persist to a service process; set `CONTENTSTUDIO_API_KEY` via systemd `Environment=`/`EnvironmentFile=`, Docker `-e`, etc., then restart. Runtimes that gate on `requires.env` (e.g. OpenClaw) stay blocked until the variable is present in the process environment.
- Resolves a docs/metadata mismatch: the frontmatter already declared `requires.env: CONTENTSTUDIO_API_KEY`, but the body only documented `auth:login`, so OpenClaw operators were left blocked with no instruction on how to satisfy the gate.
- No CLI source-code changes — the CLI already reads `CONTENTSTUDIO_API_KEY` from the environment (`src/config.ts`).

### write commands for workspaces/labels/campaigns/team + posts:create fixes

- Fixed `posts:create`: now emits top-level `content_category_id` and no longer forces `--account` when `--content-category-id` is supplied (content-category posts derive accounts from the category — previously 422'd). Added `--content-category-id`.
- `posts:create` now normalizes `--scheduled-at` to the backend's `YYYY-MM-DD HH:MM:SS` (UTC) format, and gained parity flags `--label` (repeatable, max 20), `--campaign-id`, `--approver` (repeatable) + `--approve-option` + `--approval-notes`, and `--facebook-background-id`. `--publish-type` now also accepts `now`.
- New workspace write commands: `workspaces:create`, `workspaces:update`, `workspaces:delete`.
- New label write commands: `labels:create`, `labels:update`, `labels:delete`.
- New campaign write commands: `campaigns:create`, `campaigns:update`, `campaigns:delete`.
- New team-member write commands: `team:add`, `team:update`, `team:remove` (with `--confirmed` for guarded removals).
- All new mutating commands support `--dry-run` and are added to the SKILL.md workspace-confirmation list. Added a `put` method to the API client and nock tests for every new wrapper.

## 1.0.5 — workspace confirmation before mutations

- SKILL.md: agents must now confirm the target workspace with the user before any mutating command (`accounts:connect`, `accounts:add-bluesky`, `accounts:add-facebook-group`, `posts:create`, `posts:delete`, `posts:approve`, `posts:reject`, `comments:add`, `media:upload`) instead of silently using whatever workspace is active in the CLI.
- Read-only listings (`*:list`, `workspaces:current`, etc.) continue to use the active workspace silently — the rule only applies to mutations.
- Documents the recommended pattern: run `workspaces:current`, surface the active workspace to the user, ask whether to proceed there or pick another, then either `workspaces:use <id>` or pass `--workspace <id>` for a one-off override.
- No CLI source-code changes — the CLI's default-to-active-workspace behavior is unchanged.

## 1.0.4 — update-check banner + version inlining

- New: when a newer `contentstudio-cli` is published to npm, the CLI now prints a single-line "update available" banner to stderr on startup, with install + skill-refresh hints.
- Banner is **suppressed** when:
  - `--json`, `--version`, or `--help` is in argv (avoids corrupting machine-readable / metadata output)
  - stderr isn't a TTY (avoids polluting log files / pipes)
  - `CONTENTSTUDIO_NO_UPDATE_CHECK=1` is set
- Update check is **fire-and-forget** (never blocks the command), result cached at `~/.config/contentstudio/.update-check.json` for 24h.
- Fixed: `VERSION` constant now reads from `package.json` at build time via tsup `define` — older builds had `User-Agent` header reporting `1.0.0` regardless of actual version.
- 22 new unit tests for the update checker (76/76 passing).

## 1.0.3 — account connection commands

Added 5 new commands for managing social-account connections:

- **`platforms:list`** — list all 12+ platforms available for connection, with their `connection_method` (`oauth` / `credentials` / `manual`).
- **`accounts:connect <platform>`** — generate a one-time OAuth URL for connecting a new account; `--reconnect --account-id <id>` to refresh expired accounts.
- **`accounts:add-bluesky --handle <h> --app-password <p>`** — credential-based Bluesky add (no browser). Password is redacted in `--dry-run` output.
- **`accounts:add-facebook-group --name <n> [--image <url>]`** — manual Facebook Group connection.
- **`facebook:text-backgrounds`** — list Facebook colored-background presets used in `facebook_options.facebook_background_id` on plain-text posts.

All new commands support `--json` (mutations also support `--dry-run`).

## 1.0.2 — pagination metadata for AI agents

- All `*:list` commands now surface Laravel pagination metadata (`current_page`, `per_page`, `total`, `last_page`, `from`, `to`, `has_more`) in the JSON envelope as a sibling of `data`.
- Human-mode list commands now print a "Showing X–Y of TOTAL (page N/M)" footer with a hint to fetch more pages.
- SKILL.md updated with mandatory pagination rules for AI agents — when `pagination.has_more` is true, the agent must either ask the user, auto-paginate, or filter; never silently truncate.
- 4 new pagination unit tests; total now 47 unit + 9 E2E.

## 1.0.1 — expanded README

- Full README rewrite with platform-specific examples (FB / LinkedIn / Twitter / Instagram / YouTube / TikTok / Pinterest / GMB), common workflow scripts, API endpoints table, error handling table, quick reference, and development guide.
- No code changes — docs only.

## 1.0.0 — initial release

- All 15 endpoints of the ContentStudio v1 public API exposed as `<group>:<verb>` commands.
- Human + JSON output modes (`--json`).
- `--dry-run` on every mutating command (posts:create, posts:delete, posts:approve/reject, comments:add, media:upload).
- Persistent config at `~/.config/contentstudio/config.json` (0600 perms).
- Env-var overrides: `CONTENTSTUDIO_API_KEY`, `CONTENTSTUDIO_BASE_URL`, `CONTENTSTUDIO_WORKSPACE_ID`, `CONTENTSTUDIO_CONFIG_PATH`.
- Typed errors: `AuthError`, `NotFoundError`, `ValidationError`, `RateLimitError`, `BackendError`, `ConfigError`.
- Retry on `429` and `5xx` with exponential backoff.
- 52 tests passing — unit (errors, config, API, CLI) + real-API E2E.
- SKILL.md + `.claude-plugin/` manifests for `npx skills add` and Claude Code marketplace.
