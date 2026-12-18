import { PDFDocument, StandardFonts, rgb, degrees } from "npm:pdf-lib@1.17.1";

/** Stamp every page with the buyer's email: a footer line and a faint diagonal mark. */
export async function stampPdf(master: Uint8Array, email: string, orderRef: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(master);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const footer = `Licensed to ${email} · Order ${orderRef} · Personal use only. Please don't share or repost.`;
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    let size = 7.5;
    while (font.widthOfTextAtSize(footer, size) > width - 150 && size > 5) size -= 0.25;
    page.drawText(footer, {
      x: 40, y: 16,
      size, font, color: rgb(0.45, 0.47, 0.52),
    });
    const mark = `Licensed to ${email}`;
    let ms = 22;
    while (font.widthOfTextAtSize(mark, ms) > Math.hypot(width, height) * 0.7 && ms > 8) ms -= 1;
    const mw = font.widthOfTextAtSize(mark, ms);
    const ang = Math.atan2(height, width);
    page.drawText(mark, {
      x: width / 2 - (mw / 2) * Math.cos(ang), y: height / 2 - (mw / 2) * Math.sin(ang),
      size: ms, font, color: rgb(0.12, 0.44, 0.92), opacity: 0.1, rotate: degrees((ang * 180) / Math.PI),
    });
  }
  doc.setTitle("The Internship Playbook");
  doc.setAuthor("InternSignal by Calstead Studios");
  doc.setSubject(`Licensed to ${email} (order ${orderRef})`);
  doc.setKeywords([`licensee:${email}`, `order:${orderRef}`]);
  return await doc.save();
}
