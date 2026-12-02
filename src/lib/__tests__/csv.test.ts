import { describe, expect, it } from "vitest";
import { parseCsv, parseCsvObjects } from "@/lib/csv";

describe("csv", () => {
  it("handles quotes, commas and newlines inside fields", () => {
    expect(parseCsv('a,b\n"x, y","he said ""hi""\nbye"\r\n')).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"\nbye'],
    ]);
  });
  it("maps headers to snake_case keys and skips blank rows", () => {
    const rows = parseCsvObjects("﻿Name,Post Code,Google Place ID\nCarbon,M12 5BT,abc\n,,\n");
    expect(rows).toEqual([{ name: "Carbon", post_code: "M12 5BT", google_place_id: "abc" }]);
  });
});
