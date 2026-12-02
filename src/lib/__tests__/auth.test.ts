import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const { safeNext } = await import("@/lib/auth");

describe("safeNext", () => {
  it("keeps in-site paths", () => {
    expect(safeNext("/admin/settings")).toBe("/admin/settings");
  });
  it.each([null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "admin"])(
    "falls back to home for %s",
    (value) => {
      expect(safeNext(value as string | null | undefined)).toBe("/");
    },
  );
});
