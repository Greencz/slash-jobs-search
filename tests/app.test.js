import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  score,
  search,
  jobsFor,
  inbox,
  scope,
  clusters,
  link,
  review,
  redact,
  approval,
  permitted,
  fits,
} from "../src/model.js";
import {
  messages,
  collect,
  integrate,
  listings,
  requirements,
} from "../src/imports.js";
import { sync } from "../src/feeds.js";

const job = (id, req = ["Planning", "Editing"]) => ({
  id,
  company: "Studio " + id,
  role: "Editor",
  location: "West",
  url: "https://example.org/" + id,
  req,
});
test("new profile has no imports, jobs, connections or assumptions", () => {
  const s = blank();
  for (const k of ["skills", "jobs", "notes", "sources", "history", "habits"])
    assert.deepEqual(s[k], []);
  assert.deepEqual(s.agents, {});
});
test("distinct skills, floor, unclear requirements", () => {
  assert.deepEqual(score(["a", "A", " b", "c", " "], ["A", "B"]), {
    percent: 66,
    need: ["A", "b", "c"],
    gaps: ["c"],
  });
  assert.equal(score([], ["a"]).percent, null);
  assert.equal(score(["a"], []).percent, 0);
});
test("20 and 100 inclusive, saved and unknown roles remain accessible", () => {
  const s = blank(),
    q = s.searches[0];
  s.jobs = [job("1", ["a", "b", "c", "d", "e"]), job("2", ["a"]), job("3", [])];
  s.skills = ["a"];
  q.cutoff = 20;
  assert.equal(inbox(jobsFor(s), q).length, 2);
  q.cutoff = 100;
  assert.equal(inbox(jobsFor(s), q).length, 1);
  assert.equal(scope(jobsFor(s)).length, 3);
  assert.equal(clusters(jobsFor(s)).length, 5);
  q.cutoff = 0;
  assert.equal(inbox(jobsFor(s), q).length, 2);
});
test("all searches merge duplicate URLs and exclude jobs outside both filters", () => {
  const s = blank();
  s.searches = [
    { ...search(), role: "edit" },
    { ...search(), role: "nurs" },
  ];
  s.jobs = [
    job("1"),
    { ...job("1"), url: job("1").url + "?utm_source=abc", role: "Lead editor" },
    { ...job("2"), role: "Nurse", req: ["Care"] },
    { ...job("3"), role: "Cook" },
  ];
  assert.equal(scope(jobsFor(s)).length, 2);
  assert.equal(scope(jobsFor(s), s.searches[1]).length, 1);
});
test("thousand-job graph agrees with list", () => {
  const s = blank();
  s.jobs = Array.from({ length: 1000 }, (_, i) => job(i));
  const all = scope(jobsFor(s));
  assert.equal(all.length, 1000);
  assert.deepEqual(clusters(all)[0].jobs, all);
});
test("filters reject unknown pay and location", () => {
  const q = {
    ...search(),
    pay: 50,
    remote: true,
    language: "EN",
    location: "west",
    contract: "full",
  };
  assert.equal(fits(job(1), q), false);
  assert.ok(
    fits(
      {
        ...job(1),
        pay: 50,
        remote: true,
        language: "English",
        contract: "Full-time",
      },
      q,
    ),
  );
});
test("extract only user text across Claude, Codex and chat exports", () => {
  const raw = [
    { message: { role: "assistant", content: "Skills: Java" } },
    {
      type: "response_item",
      payload: {
        role: "user",
        content: [{ type: "input_text", text: "Skills: Rust" }],
      },
    },
    {
      message: {
        role: "user",
        content: [
          { type: "tool_result", text: "Skills: Private" },
          { type: "text", text: "Skills: Baking" },
        ],
      },
    },
    {
      mapping: {
        a: {
          message: {
            author: { role: "user" },
            content: { parts: ["Skills: Bread"] },
          },
        },
      },
    },
  ]
    .map((x) => JSON.stringify(x))
    .join("\n");
  assert.deepEqual(
    messages(raw).map((x) => x.text),
    ["Skills: Rust", "Skills: Baking", "Skills: Bread"],
  );
  const batch = collect(raw, "thread.jsonl", "chat");
  let s = integrate(blank(), [batch, batch]);
  assert.equal(s.notes.length, 3);
  assert.equal(s.skills.length, 0);
  s = review(s, s.notes[0], "confirmed", "Rust");
  assert.equal(score(["Rust"], s.skills).percent, 100);
  s = review(s, s.notes[0], "pending");
  assert.equal(score(["Rust"], s.skills).percent, 0);
});
test("manual skill survives note undo, habits never score", () => {
  let s = integrate(blank(), [
    collect("User: I always check invoices", "chat.txt", "chat"),
  ]);
  s.skills = ["Editing"];
  s = review(s, s.notes[0], "confirmed");
  assert.equal(s.habits.length, 1);
  assert.deepEqual(s.skills, ["Editing"]);
});
test("LinkedIn exports keep manual positions and suggest new ones", () => {
  const s = blank();
  s.history = [{ company: "A", role: "Clerk", dates: "2000" }];
  const batch = collect(
    "Company Name,Title,Started On,Finished On\nA,Writer,2001,2003",
    "Positions.csv",
    "profile",
  );
  const merged = integrate(s, [batch, batch]);
  assert.equal(merged.history.length, 2);
  assert.equal(merged.history[0].role, "Clerk");
  assert.ok(merged.history[1].pending);
  assert.equal(
    collect("Skill\nDrawing", "Skills.csv", "profile").notes[0].label,
    "Drawing",
  );
});
test("preview required after edits, destination change, cancellation or revocation", () => {
  const c = {
    provider: "codex",
    model: "test",
    effort: "low",
    allowed: true,
    connected: true,
  };
  const raw = "Use SQL. example@example.org token=abcdef";
  const text = redact(raw),
    receipt = approval(c, text);
  assert.ok(permitted(c, text, receipt));
  assert.ok(!permitted(c, raw, approval(c, raw)));
  for (const override of [
    { provider: "claude" },
    { model: "other" },
    { effort: "high" },
    { allowed: false },
    { connected: false },
  ])
    assert.ok(!permitted({ ...c, ...override }, text, receipt));
  assert.ok(!permitted(c, text + "!", receipt));
  assert.ok(!permitted(c, text, ""));
});
test("malicious URLs and listing markup remain inert", () => {
  for (const bad of [
    "http://example.org",
    "javascript:alert(1)",
    "https://a:b@example.org",
    "data:text/html,hi",
  ])
    assert.equal(link(bad), "");
  const [j] = listings(
    {
      jobs: [
        {
          title: "Maker",
          absolute_url: job(1).url,
          content:
            "<img src=x onerror=alert(1)><p>Required skills: Drawing, Cutting</p>",
        },
      ],
    },
    { id: "a", board: "demo" },
  );
  assert.ok(!j.text.includes("<img"));
  assert.deepEqual(j.req, ["Drawing", "Cutting"]);
  assert.deepEqual(requirements("Nice to have: Writing"), []);
});
test("refresh alerts respect cutoff and preserve cached results on errors", () => {
  let s = blank();
  const src = { id: "a" };
  s.sources = [src];
  s.skills = ["Editing"];
  s.searches[0].cutoff = 50;
  const row = { ...job(1), source: "a" };
  s = sync(s, src, [row]);
  assert.equal(s.alerts.length, 1);
  s = sync(s, src, [], "offline");
  assert.equal(s.jobs.length, 1);
  s.saved = [row.url];
  s = sync(s, src, []);
  assert.equal(s.jobs[0].archived, true);
  assert.equal(sync(blank(), src, [row]).jobs.length, 0);
});
