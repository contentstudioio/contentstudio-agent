/** The three inbox report commands: what they send, and what they refuse before sending. */

import { execFile } from "child_process";
import * as http from "http";
import type { AddressInfo } from "net";
import * as os from "os";
import * as path from "path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { duration } from "../src/commands/inboxReports";

const CLI = path.resolve(__dirname, "..", "dist", "index.js");
const metric = (value: number | null) => ({ value, change: null });
const row = { assigned: 3, closed: 1, archived: 0, resolution_rate: 33.3, replies_sent: 5, first_reply: 1920, time_to_close: null };
const REPORT = {
  scope: "all", timezone: "UTC", period: { from: "2026-11-01", to: "2026-11-30" },
  overview: {
    conversations: 4, answered: 3, replies_sent: metric(7), waiting: metric(1), answered_rate: metric(75), first_reply: metric(1920),
    channels: [{ platform: "facebook", conversations: 4, answered: 3, waiting: 1, replies_sent: 7, first_reply: 1920 }],
  },
  team: {
    closed: metric(1), resolution_rate: metric(25), time_to_close: metric(null),
    members: [{ user_id: "u1", name: "Sara", ...row }], not_assigned: row, auto_replies: { replies_sent: 1, first_reply: 60 },
    other_apps: { replies_sent: 1, first_reply: null }, total: row,
  },
};

let server: http.Server;
let seen: { method?: string; url?: string; body: any }[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      seen.push({ method: req.method, url: decodeURIComponent(req.url ?? ""), body: raw ? JSON.parse(raw) : undefined });
      res.setHeader("content-type", "application/json");
      if (req.url?.endsWith("/run")) res.statusCode = 503;
      const polled = req.method === "GET" && req.url?.endsWith("/reports/r1");
      res.end(JSON.stringify(req.url?.includes("/reports/data")
        ? { status: true, report: REPORT }
        : { status: true, report: { id: "r1", status: polled ? "completed" : "pending", export_url: polled ? "https://x.test/r.pdf" : null }, report_schedule: { id: "s1", active: true } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
});
afterAll(() => void server.close());
beforeEach(() => void (seen = []));

function run(...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const env = {
    ...process.env, CONTENTSTUDIO_API_KEY: "cs_" + "f".repeat(64), CONTENTSTUDIO_WORKSPACE_ID: "w1",
    CONTENTSTUDIO_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`,
    CONTENTSTUDIO_CONFIG_PATH: path.join(os.tmpdir(), "cs-cli-none.json"),
  };
  return new Promise((done) =>
    execFile("node", [CLI, ...args], { env }, (e: any, stdout, stderr) => done({ code: e?.code ?? 0, stdout, stderr })));
}
const BASE = "/api/v1/workspaces/w1/inbox";

describe("inbox:report", () => {
  it("sends its filters and prints times a person can read", async () => {
    const r = await run("inbox:report", "--from", "2026-11-01", "--to", "2026-11-30", "--type", "post,review", "--member", "unassigned", "--platform", "facebook");
    expect(r.code).toBe(0);
    expect(seen).toEqual([{ method: "GET", body: undefined, url: `${BASE}/reports/data?date_from=2026-11-01&date_to=2026-11-30&types=post,review&members=unassigned&platforms=facebook` }]);
    for (const text of ["32m", "Sara", "Sent from other apps", "75% (3 of 4)"]) expect(r.stdout).toContain(text);
  });

  it("refuses half a date range and an unknown type before sending", async () => {
    expect((await run("inbox:report", "--from", "2026-11-01")).code).not.toBe(0);
    expect((await run("inbox:report", "--type", "mail")).code).not.toBe(0);
    expect(seen).toEqual([]);
  });

  it("writes durations", () => {
    expect([null, 59, 1920, 3600, 3720, 93600].map((s) => duration(s))).toEqual(["-", "under 1m", "32m", "1h", "1h 2m", "1d 2h"]);
  });
});

describe("inbox:report-pdf", () => {
  it("creates one and waits for its link", async () => {
    const r = await run("--json", "inbox:report-pdf", "create", "--name", "Nov", "--emails", "a@example.test", "--sections", "inbox_team", "--wait");
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("https://x.test/r.pdf");
    expect(seen[0]).toEqual({ method: "POST", url: `${BASE}/reports`, body: { name: "Nov", sections: ["inbox_team"], email_list: ["a@example.test"] } });
  }, 15_000);

  it("needs an id to delete, and a dry run sends nothing", async () => {
    expect((await run("inbox:report-pdf", "delete")).code).not.toBe(0);
    expect((await run("inbox:report-pdf", "delete", "r1", "--dry-run")).code).toBe(0);
    expect(seen).toEqual([]);
  });
});

describe("inbox:report-schedule", () => {
  it("creates, replaces and pauses", async () => {
    const flags = ["--name", "Weekly", "--frequency", "weekly", "--day-of-week", "0", "--emails", "a@example.test,b@example.test"];
    const body = { name: "Weekly", frequency: "weekly", day_of_week: 0, email_list: ["a@example.test", "b@example.test"] };
    await run("inbox:report-schedule", "create", ...flags);
    await run("inbox:report-schedule", "update", "s1", ...flags);
    await run("inbox:report-schedule", "pause", "s1");
    expect(seen).toEqual([
      { method: "POST", url: `${BASE}/report-schedules`, body },
      { method: "PUT", url: `${BASE}/report-schedules/s1`, body },
      { method: "PUT", url: `${BASE}/report-schedules/s1/state`, body: { active: false } },
    ]);
  });

  it("names what a schedule is missing", async () => {
    const r = await run("inbox:report-schedule", "create", "--name", "x", "--frequency", "monthly");
    expect(r.code).not.toBe(0);
    expect(r.stdout + r.stderr).toMatch(/--emails.*--day-of-month/);
    expect(seen).toEqual([]);
  });

  it("does not send a run twice when the answer is lost", async () => {
    expect((await run("inbox:report-schedule", "run", "s1")).code).not.toBe(0);
    expect(seen).toHaveLength(1);
  });
});
