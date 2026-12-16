import { test } from "node:test";
import assert from "node:assert/strict";
import { authReturn } from "../auth-return.ts";

test("reads tokens from the fragment", () => {
  assert.deepEqual(authReturn("padelhunt://auth#access_token=a1&refresh_token=r1&expires_in=3600"), { access_token: "a1", refresh_token: "r1" });
});
test("reads a PKCE code", () => {
  assert.deepEqual(authReturn("padelhunt://auth?code=abc"), { code: "abc" });
});
test("reports errors and ignores junk", () => {
  assert.deepEqual(authReturn("padelhunt://auth?error=access_denied&error_description=Cancelled"), { error: "Cancelled" });
  assert.equal(authReturn("padelhunt://auth"), null);
});
