// Draws the donor thank-you poster on a canvas (the browser shapes Tamil
// correctly) and returns JPEGs ready for WhatsApp. One donor = a big card;
// several = a two-column list, split into more pictures when it gets long.
import { photoUrl } from "./supabase";
import { rupees } from "./format";
import { donorPhotoPath, type DonorPhotos } from "./donorPhotos";
import type { Donation } from "./types";

const W = 1080;
const SCALE = 1.5;
const PER_PAGE = 16;
const HEAD = 762;
const GOLD = "#e8c25a";
const TITLE = "#ffd766";

export type PosterOptions = { photos: DonorPhotos; showPhotos: boolean; showAmounts: boolean };
type Ctx = CanvasRenderingContext2D;

/** "name .place" / "name  place" in the book → name on one line, the rest below it. */
export function splitDonorName(raw: string): [string, string] {
  const s = raw.trim();
  const m = /\s+\.\s*|\.\s+|\s{2,}/.exec(s);
  // Short first part = an initial such as "K. Subramani", not a name
  if (m && m.index >= 4) return [s.slice(0, m.index).trim(), s.slice(m.index + m[0].length).replace(/\s+/g, " ").trim()];
  return [s.replace(/\s+/g, " "), ""];
}

const images = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = images.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("image"));
      i.src = src;
    });
    p.catch(() => images.delete(src));
    images.set(src, p);
  }
  return p;
}

export type Fonts = { body: string; display: string };
export async function loadFonts(text: string): Promise<Fonts> {
  const css = getComputedStyle(document.documentElement);
  const body = `${css.getPropertyValue("--font-tamil").trim() || '"Noto Sans Tamil"'}, sans-serif`;
  const display = `${css.getPropertyValue("--font-display-face").trim() || '"Catamaran"'}, ${body}`;
  await Promise.all([`600 30px ${body}`, `700 30px ${body}`, `800 30px ${display}`].map((f) => document.fonts.load(f, text).catch(() => [])));
  return { body, display };
}

/** Set the largest font (down to min) at which the text fits. Returns the size. */
export function fit(ctx: Ctx, text: string, font: (px: number) => string, max: number, min: number, width: number) {
  let px = max;
  for (; px > min; px--) {
    ctx.font = font(px);
    if (ctx.measureText(text).width <= width) break;
  }
  ctx.font = font(px);
  return px;
}

/** Split into at most two lines at a word break; the last line is cut with … if still too long. */
export function twoLines(ctx: Ctx, text: string, width: number): string[] {
  const words = text.split(" ");
  let first = words[0];
  let i = 1;
  while (i < words.length && ctx.measureText(`${first} ${words[i]}`).width <= width) first += ` ${words[i++]}`;
  const rest = words.slice(i).join(" ");
  return (rest ? [first, rest] : [first]).map((line) => {
    if (ctx.measureText(line).width <= width) return line;
    const marks = Array.from(new Intl.Segmenter("ta").segment(line), (x) => x.segment);
    while (marks.length > 1 && ctx.measureText(marks.join("") + "…").width > width) marks.pop();
    return marks.join("") + "…";
  });
}

export function circlePhoto(ctx: Ctx, img: HTMLImageElement, cx: number, cy: number, r: number, ring: number) {
  ctx.fillStyle = "#cf9822";
  ctx.beginPath();
  ctx.arc(cx, cy, r + ring, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

/** Little oil lamp, shown when a donor has no photo. x,y = centre. */
export function lamp(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 40, size / 40);
  for (const [d, c] of [
    ["M20 2 q-11 14 0 22 q11 -8 0 -22", "#f28a12"],
    ["M20 11 q-5 7 0 11 q5 -4 0 -11", "#fff0ad"],
    ["M3 22 q17 8 34 0 q-3 15 -17 15 q-14 0 -17 -15", "#b8791a"],
  ]) {
    ctx.fillStyle = c;
    ctx.fill(new Path2D(d));
  }
  ctx.restore();
}

function panel(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = "#fffaeb";
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function centre(ctx: Ctx, text: string, y: number, font: string, color: string) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.fillText(text, W / 2, y);
  ctx.textAlign = "left";
}

type CardBox = { x: number; y: number; w: number; h: number; oneCol: boolean; anyPhoto: boolean; showAmounts: boolean; f: Fonts };

/** One donor's card in a list: photo or lamp, name, place and amount. */
export function donorCard(ctx: Ctx, d: Donation, pic: HTMLImageElement | null, { x, y, w, h, oneCol, anyPhoto, showAmounts, f }: CardBox) {
  const k = oneCol ? 1.45 : 1;
  const mid = y + h / 2;
  panel(ctx, x, y, w, h, 20);

  const r = (h - 28) / 2;
  const slot = anyPhoto ? r * 2 + 8 : 38 * k;
  if (pic) circlePhoto(ctx, pic, x + 14 + r + 2, mid, r - 2, 4);
  else lamp(ctx, x + 14 + slot / 2, mid, anyPhoto ? r * 1.1 : 38 * k);
  const tx = x + 14 + slot + 12;

  const [name, place] = splitDonorName(d.name);
  const amount = showAmounts ? rupees(d.amount) : "";
  ctx.font = `700 ${27 * k}px ${f.body}`;
  const aw = amount ? ctx.measureText(amount).width : 0;
  const right = x + w - 16;
  // Beside a photo in a half-width card there is no room: the amount goes below the name
  const below = anyPhoto && !oneCol && !!amount;
  const width = right - tx - (amount && !below ? aw + 14 : 0);

  const nameFont = (p: number) => `700 ${p}px ${f.body}`;
  const px = fit(ctx, name, nameFont, 26 * k, 20 * k, width);
  const nameLines = twoLines(ctx, name, width);
  const parts: { text: string; font: string; color: string; h: number }[] = nameLines.map((text) => ({ text, font: nameFont(px), color: "#3a1a12", h: px * 1.32 }));
  if (place) {
    const pp = fit(ctx, place, (p) => `600 ${p}px ${f.body}`, 20 * k, 15 * k, width);
    parts.push({ text: twoLines(ctx, place, width)[0], font: `600 ${pp}px ${f.body}`, color: "#7a5a3a", h: pp * 1.4 });
  }
  if (below) parts.push({ text: amount, font: `700 27px ${f.body}`, color: "#8e1538", h: 36 });
  let ty = mid - parts.reduce((a, p) => a + p.h, 0) / 2;
  for (const p of parts) {
    ctx.font = p.font;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, tx, ty + p.h * 0.76);
    ty += p.h;
  }
  if (amount && !below) {
    ctx.font = `700 ${27 * k}px ${f.body}`;
    ctx.fillStyle = "#8e1538";
    ctx.fillText(amount, right - aw, mid + 10 * k);
  }
}

async function drawPage(donors: Donation[], o: PosterOptions, f: Fonts, art: [HTMLImageElement, HTMLImageElement]): Promise<Blob> {
  const pics = await Promise.all(
    donors.map((d) =>
      o.showPhotos && o.photos[d.id] ? loadImage(photoUrl(donorPhotoPath(d.id), o.photos[d.id])!).catch(() => null) : null
    )
  );
  const single = donors.length === 1;
  const anyPhoto = pics.some(Boolean);
  const oneCol = donors.length <= 4;
  const rowH = oneCol ? (anyPhoto ? 184 : 124) : anyPhoto ? 140 : 104;
  const rows = oneCol ? donors.length : Math.ceil(donors.length / 2);
  const bodyH = single ? (pics[0] ? 760 : 330) : rows * (rowH + 12) - 12;
  const H = HEAD + bodyH + 250;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "alphabetic";

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#14654c");
  bg.addColorStop(0.4, "#0c4533");
  bg.addColorStop(1, "#062419");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(18, 18, W - 36, H - 36, 26);
  ctx.stroke();
  ctx.drawImage(art[0], 0, 0, W, 760);
  ctx.drawImage(art[1], 0, H - 340, W, 340);

  centre(ctx, "ஓம் ஸ்ரீ பகவதி அம்மன் துணை", 154, `700 29px ${f.body}`, "#ffe59a");
  centre(ctx, "வாங்கப்பாளையம் திருக்கோவில்", 568, `700 38px ${f.display}`, "#ffffff");
  centre(ctx, single ? "மனமார்ந்த நன்றி!" : "நன்கொடையாளர்கள்", 655, `800 76px ${f.display}`, TITLE);
  centre(ctx, single ? "புனிதப் பணிகளுக்கு நன்கொடை வழங்கியமைக்கு" : "புனிதப் பணிகளுக்கு நன்கொடை வழங்கிய நல்லுள்ளங்கள்", 714, `600 27px ${f.body}`, "#e9f3ec");

  if (single) {
    const d = donors[0];
    const [name, place] = splitDonorName(d.name);
    let y = HEAD + 16;
    if (pics[0]) {
      circlePhoto(ctx, pics[0], W / 2, y + 212, 200, 10);
      y += 444;
    }
    const h = HEAD + bodyH - y;
    panel(ctx, 90, y, W - 180, h, 30);
    const lines = [place ? 1 : 0, o.showAmounts ? 1 : 0];
    let ty = y + h / 2 + 22 - lines[0] * 26 - lines[1] * 46;
    const px = fit(ctx, name, (p) => `800 ${p}px ${f.display}`, 64, 30, W - 250);
    centre(ctx, name, ty, `800 ${px}px ${f.display}`, "#3a1a12");
    if (place) {
      ty += 54;
      const pp = fit(ctx, place, (p) => `600 ${p}px ${f.body}`, 32, 20, W - 250);
      centre(ctx, place, ty, `600 ${pp}px ${f.body}`, "#7a5a3a");
    }
    if (o.showAmounts) centre(ctx, rupees(d.amount), ty + 92, `700 66px ${f.body}`, "#8e1538");
  } else {
    const gap = 14;
    const cw = oneCol ? W - 88 : (W - 88 - gap) / 2;
    donors.forEach((d, i) => {
      const alone = !oneCol && i === donors.length - 1 && i % 2 === 0; // last card of an odd list: centred
      const x = oneCol ? 44 : alone ? (W - cw) / 2 : 44 + (i % 2) * (cw + gap);
      const y = HEAD + (oneCol ? i : Math.floor(i / 2)) * (rowH + 12);
      donorCard(ctx, d, pics[i], { x, y, w: cw, h: rowH, oneCol, anyPhoto, showAmounts: o.showAmounts, f });
    });
  }

  const fy = H - 250;
  if (!single) centre(ctx, "மனமார்ந்த நன்றி!", fy + 76, `800 44px ${f.display}`, TITLE);
  const by = single ? fy + 84 : fy + 128;
  centre(ctx, "அம்மனின் இனிய அருளும் ஆசீர்வாதமும்", by, `600 26px ${f.body}`, "#f3f7f2");
  centre(ctx, "உங்கள் குடும்பத்தில் எப்போதும் நிலவட்டும்", by + 42, `600 26px ${f.body}`, "#f3f7f2");

  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("poster"))), "image/jpeg", 0.92));
}

/** Biggest first; by receipt number when amounts are hidden. */
export const sortDonors = (donors: Donation[], showAmounts: boolean) =>
  [...donors].sort((a, b) => (showAmounts ? Number(b.amount) - Number(a.amount) : 0) || a.receipt_no - b.receipt_no);

/** Poster pictures for the chosen donors. */
export async function makePosters(donors: Donation[], o: PosterOptions): Promise<Blob[]> {
  const sorted = sortDonors(donors, o.showAmounts);
  const [fonts, top, bottom] = await Promise.all([
    loadFonts("நன்கொடை A ₹0" + sorted.map((d) => d.name).join("")),
    loadImage("/donor-poster-top.svg"),
    loadImage("/donor-poster-bottom.svg"),
  ]);
  const out: Blob[] = [];
  // Even-sized pages, so the last picture isn't left with a single name
  const pages = Math.ceil(sorted.length / PER_PAGE);
  const per = Math.ceil(sorted.length / pages / 2) * 2;
  for (let i = 0; i < sorted.length; i += per) out.push(await drawPage(sorted.slice(i, i + per), o, fonts, [top, bottom]));
  return out;
}

/** The same pictures as one PDF, a page each. */
export async function postersPdf(blobs: Blob[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  let doc: InstanceType<typeof jsPDF> | null = null;
  for (const b of blobs) {
    const bmp = await createImageBitmap(b);
    const w = 600;
    const h = (bmp.height / bmp.width) * w;
    bmp.close();
    if (!doc) doc = new jsPDF({ unit: "pt", format: [w, h], compress: true });
    else doc.addPage([w, h]);
    doc.addImage(new Uint8Array(await b.arrayBuffer()), "JPEG", 0, 0, w, h);
  }
  return doc!.output("blob");
}
