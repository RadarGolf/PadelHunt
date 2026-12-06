import { test } from "node:test";
import assert from "node:assert/strict";
import { originOf } from "../env.ts";

test("keeps only the project address", () => {
  assert.equal(originOf("https://abc.supabase.co/rest/v1"), "https://abc.supabase.co");
  assert.equal(originOf("https://abc.supabase.co/rest/v1/"), "https://abc.supabase.co");
  assert.equal(originOf("abc.supabase.co"), "https://abc.supabase.co");
  assert.equal(originOf(" http://127.0.0.1:54321/ "), "http://127.0.0.1:54321");
  assert.equal(originOf(""), "");
});
