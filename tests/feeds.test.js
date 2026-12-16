import test from "node:test";
import assert from "node:assert/strict";
import { requirements, listings } from "../src/imports.js";
import { blank, jobsFor } from "../src/model.js";
import { sync } from "../src/feeds.js";
test("HTML headings, bullets and a separate preferred section", () => {
  const [job] = listings(
    {
      jobs: [
        {
          absolute_url: "https://example.org/a",
          title: "Designer",
          content:
            "<h3>Minimum requirements</h3><ul><li>Proficiency in Drawing and Typography.</li><li>Strong presentation skills, including client reviews</li><li>Research or illustration</li></ul><h3>Preferred qualifications</h3><li>Music</li>",
        },
      ],
    },
    { board: "sample", id: "a" },
  );
  assert.deepEqual(job.req, ["Drawing", "Typography", "presentation"]);
  assert.ok(job.unclear);
  assert.deepEqual(
    requirements(
      "Required skills:\n- SQL\n- Node.js or Python\nNice to have:\n- Rust",
    ),
    ["SQL"],
  );
  assert.deepEqual(
    requirements("Your skills: nothing required\nBenefits\nArt"),
    [],
  );
});
test("saved duplicate keeps its key and edits after a refresh changes row order", () => {
  const src = { id: "a" };
  const a = {
      company: "lab",
      role: "chef",
      url: "https://example.org/a",
      source: "a",
      req: ["Cooking"],
    },
    b = { ...a, url: "https://example.org/b", source: "b" };
  const s = {
    ...blank(),
    sources: [src],
    jobs: [a, b],
    saved: [a.url],
    edits: { [a.url]: { req: ["Baking"] } },
  };
  const [job] = jobsFor(sync(s, src, [a]));
  assert.equal(job.k, a.url);
  assert.deepEqual(job.need, ["Baking"]);
});

test("employer headings distinguish required skills from values and responsibilities", () => {
  assert.deepEqual(
    requirements(
      "What we require\nProficiency in French\nWhat we value\nExperience with Publishing\nCore Responsibilities\nPresentation skills",
    ),
    ["French"],
  );
});
