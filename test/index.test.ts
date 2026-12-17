import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { score, rank, matches, type Model } from "../src/index.ts";

const model: Model = JSON.parse(readFileSync(new URL("../examples/b2b-model.json", import.meta.url), "utf8"));
const NOW = Date.parse("2026-06-15T00:00:00Z");

const hot = {
  email: "sara@acme.io", title: "Founder & CEO", country: "us", company: { size: 25 },
  tags: ["call-booked"], last_activity: "2026-06-15T00:00:00Z",
  page_views: [{ path: "/pricing" }, { path: "/pricing?plan=pro" }, { path: "/blog" }, { path: "/pricing" }, { path: "/pricing" }],
};

test("operators", () => {
  assert.equal(matches({ a: { b: "Hello" } }, { field: "a.b", op: "eq", value: "hello" }, NOW), true);
  assert.equal(matches({ d: "2026-06-10" }, { field: "d", op: "withinDays", value: 7 }, NOW), true);
  assert.equal(matches({ d: "2026-05-01" }, { field: "d", op: "olderThanDays", value: 30 }, NOW), true);
  assert.equal(matches({}, { field: "x", op: "exists" }, NOW), false);
});

test("scores with breakdown, caps and grade", () => {
  const r = score(hot, model, NOW);
  // 20 + 15 + 10 + 3*8 (capped) + 30 = 99
  assert.equal(r.score, 99);
  assert.equal(r.grade, "A");
  assert.equal(r.breakdown.find((b) => b.rule === "pricing-page")?.points, 24);
  assert.deepEqual(r.byCategory, { fit: 45, engagement: 54 });
});

test("engagement decays with half-life, fit does not", () => {
  const stale = { ...hot, last_activity: "2026-06-01T00:00:00Z" }; // 14 days = one half-life
  const r = score(stale, model, NOW);
  assert.equal(r.byCategory.engagement, 27);
  assert.equal(r.byCategory.fit, 45);
});

test("negative rules and ranking", () => {
  const cold = { email: "bob@gmail.com", title: "student", country: "FR", company: { size: 1 } };
  const ranked = rank([cold, hot], model, NOW);
  assert.equal(ranked[0].email, "sara@acme.io");
  assert.equal(ranked[1]._score.score, 0);
  assert.equal(ranked[1]._score.grade, "D");
});
