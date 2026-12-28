import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { post, readBoard } from "../scripts/board.mjs";
import { checkNote, publish } from "../scripts/notes.mjs";
import { lateFee } from "../src/fees.mjs";
import { message } from "../src/messages.mjs";
import { dueDate, holdExpired } from "../src/rules.mjs";

test("a loan is due after the loan length", () => {
  assert.equal(dueDate("2026-11-02"), "2026-11-16");
});

test("a hold is open on its last day and expired one day later", () => {
  assert.equal(holdExpired("2026-11-02", "2026-11-05"), false);
  assert.equal(holdExpired("2026-11-02", "2026-11-06"), true);
});

test("the fee starts after the free late days", () => {
  assert.equal(lateFee({ due: "2026-11-02", returned: "2026-11-04", priceCents: 9000 }), 0);
  assert.equal(lateFee({ due: "2026-11-02", returned: "2026-11-05", priceCents: 9000 }), 25);
});

test("closed days do not count as late days", () => {
  assert.equal(lateFee({ due: "2026-11-06", returned: "2026-11-09", priceCents: 9000 }), 0);
});

test("the fee stops at the price of the item", () => {
  assert.equal(lateFee({ due: "2026-09-01", returned: "2026-11-05", priceCents: 300 }), 300);
});

test("a message needs a known key and each value", () => {
  assert.equal(message("loan.started", { item: "Drill", due: "2 May" }), "You borrowed Drill. Please bring it back by 2 May.");
  assert.throws(() => message("loan.lost"), /unknown message/);
  assert.throws(() => message("loan.started", { item: "Drill" }), /needs a value for due/);
});

test("a post adds the current value of the rule to the board", () => {
  const file = join(mkdtempSync(join(tmpdir(), "desk-")), "board.json");
  writeFileSync(file, "[]");
  post("late-fee", { file, date: "2026-11-02" });
  assert.deepEqual(readBoard(file), [{ date: "2026-11-02", rule: "late-fee", value: 25, unit: "cents" }]);
  assert.throws(() => post("no-such-rule", { file }), /unknown rule/);
});

test("a note has one to five list items", () => {
  assert.deepEqual(checkNote("- One change.\n"), []);
  assert.equal(checkNote("").length, 1);
  assert.equal(checkNote("- a\n- b\n- c\n- d\n- e\n- f\n").length, 1);
  assert.equal(checkNote("One change.\n").length, 1);
});

test("a version goes out once", () => {
  const root = `${mkdtempSync(join(tmpdir(), "desk-"))}/`;
  mkdirSync(`${root}data`);
  mkdirSync(`${root}notes`);
  writeFileSync(`${root}data/feed.json`, "[]");
  writeFileSync(`${root}notes/2.0.0.md`, "- One change.\n");
  publish("2.0.0", { root });
  assert.throws(() => publish("2.0.0", { root }), /already published/);
});
