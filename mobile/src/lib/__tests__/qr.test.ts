import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStandQr } from "../qr.ts";

test("reads our stand links", () => {
  assert.deepEqual(parseStandQr("https://padelhunt.co.uk/s/carbon-padel/AbCdEf123456"), {
    slug: "carbon-padel",
    code: "AbCdEf123456",
  });
  assert.deepEqual(parseStandQr(" https://padel-hunt.vercel.app/s/x-1/AbCdEf123456_-/ "), {
    slug: "x-1",
    code: "AbCdEf123456_-",
  });
  assert.deepEqual(parseStandQr("padelhunt://s/club/AbCdEf123456"), { slug: "club", code: "AbCdEf123456" });
});

test("ignores other sites and shapes", () => {
  assert.equal(parseStandQr("https://evil.example/s/club/AbCdEf123456"), null);
  assert.equal(parseStandQr("http://padelhunt.co.uk.evil.example/s/club/AbCdEf123456"), null);
  assert.equal(parseStandQr("https://padelhunt.co.uk/s/club/short"), null);
  assert.equal(parseStandQr("https://padelhunt.co.uk/clubs/club"), null);
  assert.equal(parseStandQr("javascript:alert(1)"), null);
  assert.equal(parseStandQr("hello"), null);
});
