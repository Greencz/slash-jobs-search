import test from "node:test";
import assert from "node:assert/strict";
import { blank, manual, review, scope, jobsFor } from "../src/model.js";
import { collect, integrate } from "../src/imports.js";
test("edited evidence does not reappear after importing the same transcript", () => {
  const batch = collect("User: Skills: Art", "session.txt", "chat");
  const first = integrate(blank(), [batch]);
  const edited = review(first, first.notes[0], "confirmed", "Graphic design");
  const result = integrate(edited, [batch]);
  assert.equal(result.notes.length, 1);
  assert.deepEqual(result.skills, ["Graphic design"]);
});
test("undo preserves a skill independently confirmed elsewhere", () => {
  const first = integrate(blank(), [
    collect("User: Skills: Editing\nUser: I use Editing", "test.txt", "chat"),
  ]);
  const a = review(first, first.notes[0], "confirmed");
  const b = review(a, a.notes[1], "confirmed");
  const c = review(b, b.notes[0], "pending");
  assert.deepEqual(c.skills, ["Editing"]);
  assert.deepEqual(review(c, c.notes[1], "pending").skills, []);
});
test("expired saved jobs remain available outside active searches", () => {
  const s = blank();
  s.jobs = [
    { id: "expired", role: "x", company: "y", archived: true, req: ["test"] },
  ];
  s.saved = ["expired"];
  const jobs = jobsFor(s);
  assert.equal(scope(jobs).length, 0);
  assert.equal(s.saved[0], jobs[0].k);
});

test("re-entering a confirmed skill manually survives undo", () => {
  const a = integrate(blank(), [
    collect("User: Skills: Painting", "log.txt", "chat"),
  ]);
  const b = manual(review(a, a.notes[0], "confirmed"), "skills", ["Painting"]);
  assert.deepEqual(review(b, b.notes[0], "pending").skills, ["Painting"]);
});
test("a bridge between role and URL joins both groups with edits intact", () => {
  const s = blank(),
    a = { id: "a", company: "Press", role: "Writer", req: ["Writing"] },
    b = { ...a, id: "b", role: "Editor", url: "https://example.org/b" };
  s.jobs = [a, b, { ...b, role: a.role }];
  s.edits.a = { req: ["Editing"] };
  s.saved = [b.url];
  const result = jobsFor(s);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].need, ["Editing"]);
  assert.equal(result[0].k, b.url);
});
test("archived copies do not override the active role or requirements", () => {
  const s = blank(),
    row = {
      company: "Press",
      role: "Writer",
      req: ["Writing"],
      url: "https://example.org/a",
    };
  s.jobs = [
    { ...row, archived: true, req: ["Cooking"] },
    { ...row, role: "Editor" },
  ];
  const [j] = jobsFor(s);
  assert.deepEqual(j.need, ["Writing"]);
  assert.equal(j.role, "Editor");
});
test("skip tool results and sidechains labelled as user messages", () => {
  const rows = [
    {
      toolUseResult: {},
      message: { role: "user", content: "Skills: Gardening" },
    },
    { isSidechain: true, role: "user", content: "Skills: Fiction" },
    {
      role: "user",
      content: [null, { type: "text", text: "Skills: Painting" }],
    },
  ];
  assert.deepEqual(
    collect(JSON.stringify(rows), "chat.json", "chat").notes.map(
      (n) => n.label,
    ),
    ["Painting"],
  );
});
