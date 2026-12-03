import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { signInHandoff } from "../sign-in-handoff";

const at = (url: string) =>
  signInHandoff(new NextRequest(`https://padelhunt.test${url}`))?.headers.get("location") ?? null;

describe("signInHandoff", () => {
  it("passes stray sign-in links on to the callback", () => {
    expect(at("/?code=abc")).toBe("https://padelhunt.test/auth/callback?code=abc&next=%2F");
    expect(at("/admin?token_hash=xyz&type=email")).toBe(
      "https://padelhunt.test/auth/callback?token_hash=xyz&type=email&next=%2Fadmin",
    );
  });
  it("sends expired links to sign-in with a message", () => {
    expect(at("/?error=access_denied&error_code=otp_expired")).toBe(
      "https://padelhunt.test/sign-in?error=link",
    );
  });
  it("leaves everything else alone", () => {
    expect(at("/auth/callback?code=abc")).toBeNull();
    expect(at("/map")).toBeNull();
    expect(at("/s/agri-padel/CODE123")).toBeNull();
  });
});
