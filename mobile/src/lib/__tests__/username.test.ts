import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanName, unfinishedName, validName } from "../username.ts";

test("spaces around a username and a leading @ are dropped", () => {
  assert.equal(cleanName(" @padelpriya "), "padelpriya");
});

test("usernames are 3 to 24 letters, numbers or underscores", () => {
  for (const ok of ["abc", "Padel_Priya", "a".repeat(24)]) assert.ok(validName(ok), ok);
  for (const no of ["", "ab", "a".repeat(25), "has space", "dash-ed", "émile"]) assert.ok(!validName(no), no);
});

test("a short start isn't wrong yet, but a character that can't be used is", () => {
  assert.ok(unfinishedName(""));
  assert.ok(unfinishedName("ab"));
  assert.ok(!unfinishedName("a-"));
  assert.ok(!unfinishedName("abc"));
});
