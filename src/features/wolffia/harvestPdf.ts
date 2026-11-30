import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { downloadBlob } from '@/utils/download';

export type HarvestPdfRow = { date: string; kg: number; photo?: string };
/** A month (YYYY-MM) or a date range (YYYY-MM-DD). */
export type HarvestPdfPeriod = { month: string } | { from: string; to: string };

// A4 portrait, in points.
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const TABLE_W = PAGE_W - MARGIN * 2;
const COLUMNS = [
  { title: 'No.', width: 50 },
  { title: 'Harvest date', width: 140 },
  { title: 'Yield (kg)', width: 100 },
  { title: 'Photo', width: TABLE_W - 290 },
];
const HEADER_H = 26;
const ROW_H = 92;
const PHOTO_BOX = { w: 124, h: 76 };
const FOOTER_Y = 24;

const ink = rgb(0.075, 0.137, 0.059); // #13230f
const muted = rgb(0.373, 0.42, 0.357); // #5f6b5b
const brand = rgb(0.18, 0.49, 0.196); // #2e7d32
const tint = rgb(0.933, 0.965, 0.886); // #eef6e2
const stripe = rgb(0.969, 0.98, 0.953);
const grid = rgb(0.886, 0.91, 0.863); // #e2e8dc

/** Small upright JPEG of a photo. The canvas applies the phone's rotation and keeps the PDF small. */
async function photoJpeg(url: string) {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.fillStyle = '#ffffff'; // transparent PNG areas print white
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const jpeg = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!jpeg) throw new Error('Could not encode photo');
  return jpeg.arrayBuffer();
}

const longDate = (date: string) =>
  new Date(`${date}T12:00:00+07:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  });

/**
 * Harvest report: title, period, totals, then one table row per harvest with its photo.
 * Helvetica covers Latin text only, so the report is in English.
 */
export async function downloadHarvestPdf(filename: string, period: HarvestPdfPeriod, rows: HarvestPdfRow[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Embed each photo once, even when several rows share it.
  const images = new Map<string, PDFImage | null>();
  for (const { photo } of rows) {
    if (!photo || images.has(photo)) continue;
    try {
      images.set(photo, await doc.embedJpg(await photoJpeg(photo)));
    } catch {
      images.set(photo, null); // unreadable photo: the row says so instead of failing the report
    }
  }

  const text = (
    page: PDFPage,
    value: string,
    x: number,
    y: number,
    size: number,
    f: PDFFont = font,
    color = ink,
  ) => page.drawText(value, { x, y, size, font: f, color });

  const tableHeader = (page: PDFPage, top: number) => {
    page.drawRectangle({ x: MARGIN, y: top - HEADER_H, width: TABLE_W, height: HEADER_H, color: brand });
    let x = MARGIN;
    COLUMNS.forEach(col => {
      text(page, col.title, x + 10, top - HEADER_H / 2 - 3.5, 10, bold, rgb(1, 1, 1));
      x += col.width;
    });
    return top - HEADER_H;
  };

  // First page: title, period and the three totals.
  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;
  text(page, 'WolffiaSmart harvest report', MARGIN, y - 18, 20, bold);
  y -= 38;
  const periodText =
    'month' in period
      ? new Date(`${period.month}-15T12:00:00+07:00`).toLocaleDateString('en-GB', {
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Bangkok',
        })
      : `${longDate(period.from)} - ${longDate(period.to)}`;
  text(page, `Period: ${periodText}`, MARGIN, y, 11, font, muted);
  y -= 16;
  text(page, 'Mock-up with sample data', MARGIN, y, 9, font, muted);
  y -= 22;

  const total = rows.reduce((sum, r) => sum + r.kg, 0);
  const totals = [
    ['Total yield', `${total.toFixed(2)} kg`],
    ['Harvests', `${rows.length}`],
    ['Average per harvest', `${(rows.length ? total / rows.length : 0).toFixed(2)} kg`],
  ];
  const gap = 12;
  const boxW = (TABLE_W - gap * 2) / 3;
  totals.forEach(([label, value], i) => {
    const x = MARGIN + i * (boxW + gap);
    page.drawRectangle({ x, y: y - 54, width: boxW, height: 54, color: tint });
    text(page, label, x + 12, y - 19, 9, font, muted);
    text(page, value, x + 12, y - 41, 16, bold);
  });
  y = tableHeader(page, y - 76);

  rows.forEach((row, i) => {
    if (y - ROW_H < MARGIN + 10) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = tableHeader(page, PAGE_H - MARGIN);
    }
    const bottom = y - ROW_H;
    if (i % 2) page.drawRectangle({ x: MARGIN, y: bottom, width: TABLE_W, height: ROW_H, color: stripe });
    page.drawLine({
      start: { x: MARGIN, y: bottom },
      end: { x: MARGIN + TABLE_W, y: bottom },
      thickness: 0.6,
      color: grid,
    });

    const mid = bottom + ROW_H / 2 - 4;
    let x = MARGIN;
    text(page, String(i + 1), x + 10, mid, 11);
    x += COLUMNS[0].width;
    text(page, longDate(row.date), x + 10, mid, 11);
    x += COLUMNS[1].width;
    text(page, row.kg.toFixed(2), x + 10, mid, 11, bold);
    x += COLUMNS[2].width;

    const image = row.photo ? images.get(row.photo) : undefined;
    if (image) {
      const fit = image.scaleToFit(PHOTO_BOX.w, PHOTO_BOX.h);
      page.drawImage(image, { x: x + 10, y: bottom + (ROW_H - fit.height) / 2, ...fit });
    } else {
      text(page, row.photo ? 'Photo could not be read' : 'No photo', x + 10, mid, 10, font, muted);
    }
    y = bottom;
  });

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const label = `WolffiaSmart  |  Page ${i + 1} of ${pages.length}`;
    text(p, label, (PAGE_W - font.widthOfTextAtSize(label, 8)) / 2, FOOTER_Y, 8, font, muted);
  });

  const bytes = await doc.save();
  downloadBlob(filename, new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
}
