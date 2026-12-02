import { describe, expect, it, vi } from "vitest";

describe("publicEnv", () => {
  it("tidies pasted addresses", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "padel-hunt.vercel.app/");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", " https://abc.supabase.co/rest/v1/ ");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_1234567890");
    vi.resetModules();
    const { publicEnv } = await import("@/lib/env");
    expect(publicEnv.NEXT_PUBLIC_SITE_URL).toBe("https://padel-hunt.vercel.app");
    expect(publicEnv.NEXT_PUBLIC_SUPABASE_URL).toBe("https://abc.supabase.co");
    vi.unstubAllEnvs();
  });
});
