/**
 * The inbox report: how the inbox was answered, and by whom.
 *
 * Three commands on purpose, not one per endpoint: the numbers (`inbox:report`), the PDFs
 * (`inbox:report-pdf <action>`) and the schedules that email them
 * (`inbox:report-schedule <action>`).
 */

import type { Argv } from "yargs";

import {
  createInboxReportPdf,
  deleteInboxReportPdf,
  deleteInboxReportSchedule,
  getInboxReport,
  getInboxReportPdf,
  getInboxReportSchedule,
  listInboxReportPdfs,
  listInboxReportSchedules,
  retryInboxReportPdf,
  runInboxReportSchedule,
  saveInboxReportSchedule,
  setInboxReportScheduleState,
} from "../api";
import {
  buildClient,
  emitDryRun,
  isDryRun,
  resolveWorkspace,
  run,
} from "../cliCtx";
import { ConfigError } from "../errors";
import * as out from "../output";

const TYPES = ["conversation", "post", "review"] as const;
const PLATFORMS = ["instagram", "facebook", "linkedin", "gmb", "youtube", "threads", "whatsapp"];
const SECTIONS = [
  "inbox_overview",
  "inbox_conversations_by_day",
  "inbox_first_reply",
  "inbox_channels",
  "inbox_team_overview",
  "inbox_member_replies",
  "inbox_team",
];
const PDF_ACTIONS = ["list", "get", "create", "retry", "delete"] as const;
const SCHEDULE_ACTIONS = ["list", "get", "create", "update", "pause", "resume", "run", "delete"] as const;

/** Counting a large workspace can take the server up to 110 seconds. */
const REPORT_TIMEOUT_MS = 120_000;
const POLL_INTERVAL_MS = 5_000;
const DEFAULT_WAIT_SECONDS = 300;

/** A change is sent once: a retry after a lost answer could email everyone twice. */
const clientFor = (action: string) => (["list", "get"].includes(action) ? {} : { retries: 0 });

/** A repeatable option that also takes commas: `--type post --type review` or `--type post,review`. */
function list(v: unknown): string[] | undefined {
  if (v === undefined || v === null) return undefined;
  const items = (Array.isArray(v) ? v : [v])
    .flatMap((s) => String(s).split(","))
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}

function oneOf(values: string[] | undefined, allowed: readonly string[], flag: string) {
  const bad = values?.find((v) => !allowed.includes(v));
  if (bad) throw new ConfigError(`${flag}: "${bad}" is not one of ${allowed.join(", ")}.`);
  return values;
}

/** Seconds as a person reads them; a dash for "nothing to measure", which is not zero. */
export function duration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "-";
  if (seconds < 60) return "under 1m";
  const total = Math.round(seconds / 60);
  const [d, h, m] = [Math.floor(total / 1440), Math.floor((total % 1440) / 60), total % 60];
  if (d) return h ? `${d}d ${h}h` : `${d}d`;
  if (h) return m ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

const count = (v: unknown) => (v === null || v === undefined ? "-" : String(v));
const percent = (v: number | null | undefined) =>
  v === null || v === undefined ? "-" : `${Math.round(v)}%`;

function printReport(report: any): void {
  const { overview, team, period } = report;
  out.section(`Inbox report, ${period.from} to ${period.to} (${report.timezone})`);
  out.status("Replies sent", count(overview.replies_sent.value));
  out.status("Waiting for a reply", count(overview.waiting.value));
  out.status("Answered", `${percent(overview.answered_rate.value)} (${overview.answered} of ${overview.conversations})`);
  out.status("First reply", duration(overview.first_reply.value));
  out.status("Closed", `${count(team.closed.value)} (${percent(team.resolution_rate.value)})`);
  out.status("Time to close", duration(team.time_to_close.value));
  out.section("By channel");
  out.table(
    ["Channel", "Conversations", "Answered", "Waiting", "Replies", "First reply"],
    overview.channels.map((c: any) => [
      c.platform, count(c.conversations), count(c.answered), count(c.waiting), count(c.replies_sent), duration(c.first_reply),
    ]),
  );
  out.section(report.scope === "own" ? "You" : "Team");
  const handled = (name: string, id: string, r: any) => [
    name, id, count(r.assigned), count(r.closed), count(r.archived), count(r.replies_sent), duration(r.first_reply), duration(r.time_to_close),
  ];
  const rows = team.members.map((m: any) => handled(m.name || "Former member", m.user_id, m));
  for (const [name, row] of [
    ["Not assigned", team.not_assigned], ["Auto replies", team.auto_replies], ["Sent from other apps", team.other_apps], ["Total", team.total],
  ]) {
    if (row) rows.push(handled(name, "-", row));
  }
  out.table(["Member", "User ID", "Assigned", "Closed", "Archived", "Replies", "First reply", "Time to close"], rows);
}

function filters<T>(y: Argv<T>) {
  return y
    .option("accounts", { type: "string", describe: "Account ids, comma-separated. Default: every account with an inbox." })
    .option("type", { type: "string", describe: "conversation (private chats), post (comments), review. Comma-separated or repeated. Default: all." })
    .option("member", { type: "string", describe: "User ids, or 'unassigned'. Comma-separated or repeated. Default: everyone." });
}

function period<T>(y: Argv<T>) {
  return y
    .option("from", { type: "string", describe: "First day, YYYY-MM-DD. Default: the last 30 days." })
    .option("to", { type: "string", describe: "Last day, YYYY-MM-DD, included. At most 366 days." });
}

function dates(argv: any): { date_from?: string; date_to?: string } {
  if (!argv.from !== !argv.to) throw new ConfigError("Give both --from and --to, or neither for the last 30 days.");
  return { date_from: argv.from, date_to: argv.to };
}

const filterBody = (argv: any) => ({
  accounts: list(argv.accounts),
  types: oneOf(list(argv.type), TYPES, "--type"),
  members: list(argv.member),
});

const deliveryBody = (argv: any) => ({
  sections: oneOf(list(argv.sections), SECTIONS, "--sections"),
  email_list: list(argv.emails),
  callback_url: argv["callback-url"] ?? argv.callbackUrl,
});

function delivery<T>(y: Argv<T>) {
  return y
    .option("name", { type: "string" })
    .option("sections", { type: "string", describe: `Parts of the PDF. Default: all. ${SECTIONS.join(", ")}` })
    .option("emails", { type: "string", describe: "Comma-separated recipients. They get real email." })
    .option("callback-url", { type: "string", describe: "Notify this https URL when the PDF is ready." })
    .option("dry-run", { type: "boolean", default: false });
}

function need(id: unknown, action: string, what: string): string {
  if (!id) throw new ConfigError(`"${action}" needs a ${what}.`);
  return String(id);
}

const pdfRow = (r: any) => [String(r.id), String(r.name ?? "-"), String(r.date ?? "-"), String(r.status), r.export_url ? "yes" : "no"];

function printPdf(d: any): void {
  const r = d?.report ?? d;
  out.status("ID", String(r?.id ?? "-"));
  out.status("Status", String(r?.status ?? "-"));
  if (r?.error_message) out.status("Error", String(r.error_message));
  if (r?.export_url) out.status("Download", String(r.export_url));
}

function printSchedule(d: any): void {
  const s = d?.report_schedule ?? d;
  out.status("ID", String(s?.id ?? "-"));
  out.status("Name", String(s?.name ?? "-"));
  out.status("Frequency", String(s?.frequency ?? "-"));
  out.status("Active", s?.active ? "yes" : "no");
  out.status("Next run", String(s?.next_run_at ?? "-"));
}

export function registerInboxReports<T>(yargs: Argv<T>): Argv<T> {
  return yargs
    .command(
      "inbox:report",
      "How the inbox was answered and by whom: replies, waiting, first reply time, per channel and team member.",
      (y) =>
        filters(period(y))
          .option("platform", { type: "string", describe: `Channels. Comma-separated or repeated. ${PLATFORMS.join(", ")}` })
          .option("timezone", { type: "string", describe: "IANA time zone. Default: the workspace's." })
          .option("member-details", { type: "boolean", default: false, describe: "Add each member's replies per day and numbers per channel (--json)." }),
      run(async (argv: any, g) => {
        const params = {
          ...dates(argv),
          ...filterBody(argv),
          platforms: oneOf(list(argv.platform), PLATFORMS, "--platform"),
          timezone: argv.timezone,
          member_details: argv["member-details"] ?? argv.memberDetails ? "true" : undefined,
        };
        const { cfg, client } = buildClient(g, { timeoutMs: REPORT_TIMEOUT_MS });
        const data = await getInboxReport(client, resolveWorkspace(cfg, g), params);
        out.emitSuccess(data?.report ?? data, g, printReport);
      }),
    )
    .command(
      "inbox:report-pdf <action> [report_id]",
      "The report as a PDF: list, get, create, retry, delete. create is async; add --wait to get the download URL.",
      (y) =>
        delivery(filters(period(y.positional("action", { choices: PDF_ACTIONS, demandOption: true }).positional("report_id", { type: "string" }))))
          .option("wait", { type: "boolean", default: false, describe: "With get or create: poll until the PDF is ready or failed." })
          .option("timeout", { type: "number", default: DEFAULT_WAIT_SECONDS, describe: "Seconds to wait with --wait." }),
      run(async (argv: any, g) => {
        const { cfg, client } = buildClient(g, clientFor(argv.action));
        const wid = resolveWorkspace(cfg, g);
        const base = `/workspaces/${wid}/inbox/reports`;
        const wait = async (payload: any) => {
          const deadline = Date.now() + Number(argv.timeout) * 1000;
          while (argv.wait && !["completed", "failed"].includes(String(payload?.report?.status))) {
            if (Date.now() >= deadline) {
              throw new ConfigError(`The PDF was still "${payload?.report?.status}" after ${argv.timeout}s. Check later: inbox:report-pdf get ${payload?.report?.id}`);
            }
            await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
            payload = await getInboxReportPdf(client, wid, String(payload.report.id));
          }
          return payload;
        };
        switch (argv.action as (typeof PDF_ACTIONS)[number]) {
          case "list": {
            const items = (await listInboxReportPdfs(client, wid))?.reports ?? [];
            return out.emitSuccess(items, g, () => out.table(["ID", "Name", "Dates", "Status", "Ready"], items.map(pdfRow)));
          }
          case "get":
            return out.emitSuccess(await wait(await getInboxReportPdf(client, wid, need(argv.report_id, "get", "report_id"))), g, printPdf);
          case "create": {
            const body = { name: argv.name, ...dates(argv), ...filterBody(argv), ...deliveryBody(argv) };
            if (isDryRun(argv)) return emitDryRun(g, `POST ${base}`, body, "export the inbox report");
            return out.emitSuccess(await wait(await createInboxReportPdf(client, wid, body)), g, (d: any) => {
              printPdf(d);
              if (!argv.wait) out.info(`Poll with: contentstudio inbox:report-pdf get ${d?.report?.id} --wait`);
            });
          }
          case "retry": {
            const id = need(argv.report_id, "retry", "report_id");
            if (isDryRun(argv)) return emitDryRun(g, `POST ${base}/${id}/retry`, undefined, "retry the PDF");
            return out.emitSuccess(await retryInboxReportPdf(client, wid, id), g, (d: any) =>
              d?.retried ? out.success("Retry queued.") : out.info("Nothing to retry."));
          }
          case "delete": {
            const id = need(argv.report_id, "delete", "report_id");
            if (isDryRun(argv)) return emitDryRun(g, `DELETE ${base}/${id}`, undefined, "delete the PDF");
            return out.emitSuccess(await deleteInboxReportPdf(client, wid, id), g, () => out.success("PDF deleted."));
          }
        }
      }),
    )
    .command(
      "inbox:report-schedule <action> [schedule_id]",
      "Email the report every week or month: list, get, create, update, pause, resume, run, delete. run emails the recipients now.",
      (y) =>
        delivery(filters(y.positional("action", { choices: SCHEDULE_ACTIONS, demandOption: true }).positional("schedule_id", { type: "string" })))
          .option("frequency", { type: "string", choices: ["weekly", "monthly"] })
          .option("day-of-week", { type: "number", describe: "0-6, Sunday first. Required when weekly." })
          .option("day-of-month", { type: "number", describe: "1-28. Required when monthly." })
          .option("timezone", { type: "string", describe: "IANA time zone. Default: the workspace's." }),
      run(async (argv: any, g) => {
        const { cfg, client } = buildClient(g, clientFor(argv.action));
        const wid = resolveWorkspace(cfg, g);
        const base = `/workspaces/${wid}/inbox/report-schedules`;
        const action = argv.action as (typeof SCHEDULE_ACTIONS)[number];
        if (action === "list") {
          const items = (await listInboxReportSchedules(client, wid))?.report_schedules ?? [];
          return out.emitSuccess(items, g, () =>
            out.table(
              ["ID", "Name", "Frequency", "Active", "Recipients", "Next run"],
              items.map((s: any) => [String(s.id), String(s.name ?? "-"), String(s.frequency ?? "-"), s.active ? "yes" : "no", (s.email_list ?? []).join(", "), String(s.next_run_at ?? "-")]),
            ));
        }
        const id = action === "create" ? undefined : need(argv.schedule_id, action, "schedule_id");
        switch (action) {
          case "get":
            return out.emitSuccess(await getInboxReportSchedule(client, wid, id!), g, printSchedule);
          case "create":
          case "update": {
            const body = {
              name: argv.name,
              frequency: argv.frequency,
              day_of_week: argv["day-of-week"] ?? argv.dayOfWeek,
              day_of_month: argv["day-of-month"] ?? argv.dayOfMonth,
              timezone: argv.timezone,
              ...filterBody(argv),
              ...deliveryBody(argv),
            };
            // An update replaces the schedule, so it needs the same fields as a new one.
            const missing = [
              !body.name && "--name", !body.frequency && "--frequency", !body.email_list && "--emails",
              body.frequency === "weekly" && body.day_of_week === undefined && "--day-of-week",
              body.frequency === "monthly" && body.day_of_month === undefined && "--day-of-month",
            ].filter(Boolean);
            if (missing.length) throw new ConfigError(`"${action}" needs ${missing.join(", ")}.${id ? " An update replaces the whole schedule." : ""}`);
            if (isDryRun(argv)) return emitDryRun(g, id ? `PUT ${base}/${id}` : `POST ${base}`, body, `${action} the schedule`);
            return out.emitSuccess(await saveInboxReportSchedule(client, wid, body, id), g, printSchedule);
          }
          case "pause":
          case "resume": {
            const active = action === "resume";
            if (isDryRun(argv)) return emitDryRun(g, `PUT ${base}/${id}/state`, { active }, `${action} the schedule`);
            return out.emitSuccess(await setInboxReportScheduleState(client, wid, id!, active), g, printSchedule);
          }
          case "run":
            if (isDryRun(argv)) return emitDryRun(g, `POST ${base}/${id}/run`, undefined, "email the report now");
            return out.emitSuccess(await runInboxReportSchedule(client, wid, id!), g, () => out.success("Run queued. Its recipients are emailed when the PDF is ready."));
          case "delete":
            if (isDryRun(argv)) return emitDryRun(g, `DELETE ${base}/${id}`, undefined, "delete the schedule");
            return out.emitSuccess(await deleteInboxReportSchedule(client, wid, id!), g, () => out.success("Schedule deleted."));
        }
      }),
    );
}
