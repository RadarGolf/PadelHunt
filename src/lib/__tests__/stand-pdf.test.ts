import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildStandPdf } from "@/lib/stand-pdf";

describe("buildStandPdf", () => {
  it("makes a one-page A5 PDF, even for awkward names", async () => {
    const bytes = await buildStandPdf("Café Padel – The Very Long Name Indoor Padel Centre 🎾", "https://padelhunt.co.uk/s/x/abc");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(Math.round(doc.getPage(0).getWidth())).toBe(420);
  });
});
