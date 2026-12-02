import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { pdfSafe } from "@/lib/club-forms";

const ORANGE = rgb(1, 0x5f / 255, 0x1f / 255);
const NAVY = rgb(0x0b / 255, 0x1a / 255, 0x33 / 255);
const CREAM = rgb(0xf6 / 255, 0xf0 / 255, 0xe4 / 255);

/** An A5 counter stand: brand header, big QR code drawn as vectors, short instructions. */
export async function buildStandPdf(clubName: string, url: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`PadelHunt stand - ${pdfSafe(clubName)}`);
  pdf.setCreator("PadelHunt");
  const page = pdf.addPage([419.53, 595.28]); // A5 portrait, points
  const { width, height } = page.getSize();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 0, y: 0, width, height, color: CREAM });
  page.drawRectangle({ x: 0, y: height - 90, width, height: 90, color: NAVY });
  const centre = (text: string, font: typeof bold, size: number, y: number, color = NAVY) => {
    page.drawText(text, { x: (width - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
  };
  centre("PADELHUNT", bold, 34, height - 58, ORANGE);
  centre("Scan to collect", bold, 22, height - 130);

  // Shrink long club names to fit.
  const name = pdfSafe(clubName).trim() || "this club";
  let size = 26;
  while (size > 12 && bold.widthOfTextAtSize(name, size) > width - 48) size -= 1;
  centre(name, bold, size, height - 165, ORANGE);

  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const qrSize = 260;
  const quiet = 4;
  const cell = qrSize / (n + quiet * 2);
  const left = (width - qrSize) / 2;
  const bottom = 150;
  page.drawRectangle({ x: left, y: bottom, width: qrSize, height: qrSize, color: rgb(1, 1, 1) });
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) {
        page.drawRectangle({
          x: left + (c + quiet) * cell,
          y: bottom + qrSize - (r + quiet + 1) * cell,
          width: cell + 0.05,
          height: cell + 0.05,
          color: rgb(0, 0, 0),
        });
      }
    }
  }

  centre("Open your phone camera and point it at the code.", regular, 12, 118);
  centre("Sign in, allow location, and the club joins your collection.", regular, 12, 100);
  centre("Phone won't play ball? Show the desk your 4-digit code.", regular, 10, 70, rgb(0.35, 0.35, 0.4));
  centre("padelhunt.co.uk", bold, 12, 36, ORANGE);
  return pdf.save();
}
