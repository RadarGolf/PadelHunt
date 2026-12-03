import { describe, expect, it } from "vitest";
import { PASSWORD_MIN, passwordProblem, signInMode } from "../password";

describe("passwordProblem", () => {
  it("needs at least 7 characters", () => {
    expect(PASSWORD_MIN).toBe(7);
    expect(passwordProblem("abc123")).toMatch(/at least 7/);
    expect(passwordProblem("abc1234")).toBeNull();
  });
  it("rejects missing, blank and over-long passwords", () => {
    expect(passwordProblem(null)).toBe("Enter a password.");
    expect(passwordProblem("")).toBe("Enter a password.");
    expect(passwordProblem("         ")).toMatch(/only spaces/);
    expect(passwordProblem("x".repeat(73))).toMatch(/too long/);
    // Multi-byte characters count by bytes, as bcrypt does.
    expect(passwordProblem("é".repeat(40))).toMatch(/too long/);
  });
});

describe("signInMode", () => {
  it("falls back to sign-in", () => {
    expect(signInMode("sign-up")).toBe("sign-up");
    expect(signInMode("reset")).toBe("reset");
    expect(signInMode("nope")).toBe("sign-in");
    expect(signInMode(undefined)).toBe("sign-in");
  });
});
