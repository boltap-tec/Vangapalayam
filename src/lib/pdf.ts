// PDF export that renders Tamil correctly: each A4 page is laid out by the
// browser (which shapes Tamil script properly), captured as an image and
// placed into the PDF. Loaded on demand only when someone exports.
//
// Look: temple-green header band with gold title, a coloured section per
// sheet with summary cards, zebra table with coloured money columns
// (paid = green, pending = red), % columns as mini progress bars, a totals
// row, and a footer with page numbers on every page.
import { jsPDF } from "jspdf";
import { toJpeg } from "html-to-image";

type Row = Record<string, unknown>;

const MONEY = /amount|tax|paid|pending|due|cleared|total|cash|account|upi/i;
const PERCENT = /%|percent/i;
const NO_SUM = /%|percent|ref|receipt_?no|^no$|^#|year|mobile|phone/i;
const BAD = /pending|due/i;
const GOOD = /paid|cleared|collected/i;

const C = {
  deep: "#072619",
  green: "#0f4d3a",
  green2: "#17694f",
  gold: "#c99a2e",
  goldL: "#f4d27a",
  cream: "#fbf6e9",
  ink: "#14261d",
  mute: "#5b6b5f",
  red: "#c0262d",
  ok: "#0b7a3b",
};

/** One accent per section so a multi-part report is easy to scan. */
const ACCENTS = [
  { main: "#0f4d3a", soft: "#e7f3ec", head: "linear-gradient(90deg,#0f4d3a,#17694f)" },
  { main: "#9c5d0b", soft: "#fdf3e1", head: "linear-gradient(90deg,#a8650f,#c99a2e)" },
  { main: "#1f5fae", soft: "#e8f0fb", head: "linear-gradient(90deg,#1f5fae,#3a7fd0)" },
  { main: "#6d3fb3", soft: "#f1eafb", head: "linear-gradient(90deg,#6d3fb3,#8b5fd1)" },
  { main: "#0e7c86", soft: "#e4f5f6", head: "linear-gradient(90deg,#0e7c86,#1ea3ad)" },
];
const ALERT = { main: "#b3261e", soft: "#fdecea", head: "linear-gradient(90deg,#a3221b,#d1453c)" };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const label = (s: string) => s.replace(/_/g, " ");
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

function cellText(k: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return MONEY.test(k) && !PERCENT.test(k) ? inr(v) : v.toLocaleString("en-IN");
  return String(v);
}

function toneOf(k: string, v: unknown): string {
  if (typeof v !== "number" || !MONEY.test(k)) return "";
  if (BAD.test(k)) return v > 0 ? `color:${C.red};font-weight:700;` : `color:${C.ok};`;
  if (GOOD.test(k)) return `color:${C.ok};font-weight:700;`;
  if (/^total/i.test(k)) return `color:${C.green};font-weight:800;`;
  return "";
}

function percentCell(v: number, accent: string) {
  const p = Math.max(0, Math.min(100, v));
  const col = p >= 75 ? "#0b7a3b" : p >= 40 ? "#d08a00" : "#c0262d";
  return `<div style="display:flex;align-items:center;gap:6px;justify-content:flex-end">
      <div style="flex:1;min-width:46px;height:7px;border-radius:9px;background:#ece6d6;overflow:hidden">
        <div style="width:${p}%;height:100%;border-radius:9px;background:${col}"></div>
      </div>
      <b style="color:${accent};min-width:34px;text-align:right">${Math.round(v)}%</b>
    </div>`;
}

async function iconDataUrl(): Promise<string> {
  try {
    const res = await fetch("/icon.svg");
    if (!res.ok) return "";
    const svg = await res.text();
    return "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
  } catch {
    return "";
  }
}

let fontCssCache: Promise<string> | null = null;

/**
 * The app's fonts as CSS with the font files inlined. Pages are drawn as
 * pictures, and a picture can't fetch fonts on its own, so without this the
 * phone's plain system Tamil font is used (uneven, "broken" letters).
 */
function appFontCss(): Promise<string> {
  if (fontCssCache) return fontCssCache;
  fontCssCache = (async () => {
    await document.fonts.ready;
    const toData = async (url: string) => {
      const blob = await (await fetch(url)).blob();
      return await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(r.error);
        r.readAsDataURL(blob);
      });
    };
    const out: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(rules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        if (!/noto sans tamil|catamaran/i.test(rule.style.getPropertyValue("font-family"))) continue;
        let css = rule.cssText;
        const base = sheet.href || location.href;
        for (const m of css.matchAll(/url\((["']?)([^"')]+)\1\)/g)) {
          if (m[2].startsWith("data:")) continue;
          try {
            css = css.replace(m[0], `url("${await toData(new URL(m[2], base).href)}")`);
          } catch {
            /* keep the remote url */
          }
        }
        out.push(css);
      }
    }
    return out.join("\n");
  })().catch(() => "");
  return fontCssCache;
}

export async function buildPdf(title: string, sheets: Record<string, Row[]>): Promise<jsPDF> {
  const entries = Object.entries(sheets).filter(([, rows]) => rows.length);
  const wide = entries.some(([, rows]) => Object.keys(rows[0]).length > 6);
  const W = wide ? 1123 : 794;
  const H = wide ? 794 : 1123;
  const doc = new jsPDF({ orientation: wide ? "landscape" : "portrait", unit: "pt", format: "a4", compress: true });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const css = getComputedStyle(document.documentElement);
  const font = `${css.getPropertyValue("--font-tamil") || '"Noto Sans Tamil"'}, sans-serif`;
  const fontEmbedCSS = await appFontCss();
  const now = new Date();
  const today = now.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const time = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  const icon = await iconDataUrl();

  const HEAD = 104;
  const FOOT = 44;
  const PADX = 34;

  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-20000px;top:0;z-index:-1;";
  document.body.appendChild(host);

  const pages: HTMLDivElement[] = [];

  /** New A4 page; returns its content box (fixed height, used to detect overflow). */
  const newPage = () => {
    const page = document.createElement("div");
    page.style.cssText = `position:relative;width:${W}px;height:${H}px;box-sizing:border-box;background:#fff;color:${C.ink};font-family:${font};overflow:hidden;`;
    page.innerHTML = `
      <div style="position:absolute;inset:0;background:
          radial-gradient(circle at 100% 100%, rgba(201,154,46,.10), transparent 32%),
          radial-gradient(circle at 0% 60%, rgba(15,77,58,.05), transparent 35%);"></div>
      <div style="position:relative;height:${HEAD}px;box-sizing:border-box;padding:18px ${PADX}px;display:flex;align-items:center;gap:16px;
                  background:linear-gradient(120deg,${C.deep} 0%,${C.green} 55%,${C.green2} 100%);color:#fff;overflow:hidden">
        <div style="position:absolute;right:-70px;top:-90px;width:260px;height:260px;border-radius:50%;opacity:.16;
                    background:repeating-conic-gradient(rgba(252,211,77,.9) 0deg 6deg, transparent 6deg 18deg)"></div>
        ${icon ? `<img src="${icon}" style="width:60px;height:60px;border-radius:16px;box-shadow:0 0 0 2px rgba(244,210,122,.55)"/>` : `<div style="font-size:44px">🛕</div>`}
        <div style="flex:1;min-width:0;position:relative">
          <div style="font-size:24px;font-weight:800;color:${C.goldL};letter-spacing:.2px">வாங்கப்பாளையம் திருக்கோவில்</div>
          <div style="font-size:12px;color:rgba(255,255,255,.75);margin-top:1px">திருக்கோவில் வரி &amp; நன்கொடை · Temple Tax &amp; Donations</div>
          <div style="font-size:16px;font-weight:700;margin-top:6px;color:#fff">${esc(title)}</div>
        </div>
        <div style="position:relative;text-align:right;font-size:11px;color:rgba(255,255,255,.8);line-height:1.6">
          <div style="display:inline-block;background:linear-gradient(135deg,#f0cd6b,${C.gold});color:${C.deep};font-weight:800;border-radius:999px;padding:4px 12px;font-size:12px">📅 ${today}</div>
          <div>${time}</div>
        </div>
      </div>
      <div style="position:relative;height:4px;background:linear-gradient(90deg,${C.gold},${C.goldL},${C.gold})"></div>
      <div data-content style="position:relative;box-sizing:border-box;height:${H - HEAD - 4 - FOOT}px;padding:18px ${PADX}px 8px;overflow:hidden"></div>
      <div style="position:absolute;left:${PADX}px;right:${PADX}px;bottom:0;height:${FOOT}px;display:flex;align-items:center;justify-content:space-between;
                  border-top:1.5px solid #e8dcbc;font-size:10.5px;color:${C.mute}">
        <span>🙏 ஓம் ஸ்ரீ பகவதி அம்மன் துணை</span>
        <span style="color:#9a8a62">Vangapalayam Temple · ${today}</span>
        <span data-pn style="background:${C.green};color:#fff;border-radius:999px;padding:3px 10px;font-weight:700"></span>
      </div>`;
    host.appendChild(page);
    pages.push(page);
    return page.querySelector("[data-content]") as HTMLDivElement;
  };

  const overflow = (box: HTMLDivElement) => box.scrollHeight > box.clientHeight + 1;

  /** Section = heading (+ summary cards on its first page) + table head. */
  const addSection = (
    box: HTMLDivElement,
    sheet: string,
    cols: string[],
    rows: Row[],
    accent: (typeof ACCENTS)[number],
    first: boolean,
    sums: Record<string, number>
  ) => {
    const wrap = document.createElement("div");
    wrap.style.cssText = "margin-bottom:18px";
    const moneyCols = cols.filter((c) => c in sums && MONEY.test(c)).slice(0, wide ? 5 : 4);
    const cards = first
      ? `<div style="display:flex;gap:10px;margin:10px 0 12px">
          <div style="flex:1;border-radius:14px;padding:10px 12px;background:${accent.soft};border:1px solid ${accent.main}22">
            <div style="font-size:10.5px;color:${C.mute}">பதிவுகள் · Records</div>
            <div style="font-size:19px;font-weight:800;color:${accent.main}">${rows.length.toLocaleString("en-IN")}</div>
          </div>
          ${moneyCols
            .map((c) => {
              const tone = BAD.test(c) ? C.red : GOOD.test(c) ? C.ok : accent.main;
              return `<div style="flex:1;border-radius:14px;padding:10px 12px;background:#fff;border:1px solid #eadfc4;box-shadow:0 2px 6px rgba(11,58,44,.06)">
                <div style="font-size:10.5px;color:${C.mute}">${esc(label(c))}</div>
                <div style="font-size:19px;font-weight:800;color:${tone};white-space:nowrap">${inr(sums[c])}</div>
              </div>`;
            })
            .join("")}
        </div>`
      : "";
    wrap.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px">
        <div style="width:6px;height:24px;border-radius:4px;background:${accent.head}"></div>
        <div style="font-size:16px;font-weight:800;color:${accent.main}">${esc(label(sheet))}${first ? "" : ` <span style="font-size:11px;font-weight:600;color:${C.mute}">(தொடர்ச்சி · contd.)</span>`}</div>
        <div style="margin-left:auto;font-size:11px;font-weight:700;color:${accent.main};background:${accent.soft};border-radius:999px;padding:3px 10px">${rows.length}</div>
      </div>
      ${cards}
      <table style="width:100%;border-collapse:separate;border-spacing:0;font-size:11.5px;line-height:1.35;border-radius:12px;overflow:hidden;border:1px solid #e6dcc2">
        <thead><tr style="background:${accent.head}">
          <th style="color:#fff;text-align:center;padding:7px 6px;font-weight:700;width:26px">#</th>
          ${cols
            .map((c) => {
              const right = rows.some((r) => typeof r[c] === "number");
              return `<th style="color:#fff;text-align:${right ? "right" : "left"};padding:7px 8px;font-weight:700;white-space:nowrap">${esc(label(c))}</th>`;
            })
            .join("")}
        </tr></thead>
        <tbody></tbody>
      </table>`;
    if (!first) wrap.style.marginTop = "0";
    box.appendChild(wrap);
    return { wrap, tbody: wrap.querySelector("tbody") as HTMLTableSectionElement };
  };

  let box = newPage();
  let sheetNo = 0;
  for (const [sheet, rows] of entries) {
    const cols = Object.keys(rows[0]);
    const accent = /pending|due|no_payment/i.test(sheet) ? ALERT : ACCENTS[sheetNo++ % ACCENTS.length];
    const sums: Record<string, number> = {};
    cols.forEach((c) => {
      if (NO_SUM.test(c)) return;
      const nums = rows.map((r) => r[c]).filter((v): v is number => typeof v === "number");
      if (nums.length && nums.length >= rows.filter((r) => r[c] !== null && r[c] !== undefined && r[c] !== "").length)
        sums[c] = nums.reduce((a, b) => a + b, 0);
    });

    let sec = addSection(box, sheet, cols, rows, accent, true, sums);
    // Not even the heading fits under the previous section: start a fresh page.
    if (overflow(box) && box.children.length > 1) {
      sec.wrap.remove();
      box = newPage();
      sec = addSection(box, sheet, cols, rows, accent, true, sums);
    }
    let firstOnPage = true;

    const place = (tr: HTMLTableRowElement) => {
      sec.tbody.appendChild(tr);
      if (!overflow(box)) return;
      sec.tbody.removeChild(tr);
      if (firstOnPage && !sec.tbody.children.length && box.children.length > 1) {
        // The section's first row didn't fit: move the whole section on.
        sec.wrap.remove();
        box = newPage();
        sec = addSection(box, sheet, cols, rows, accent, true, sums);
      } else {
        box = newPage();
        sec = addSection(box, sheet, cols, rows, accent, false, sums);
        firstOnPage = false;
      }
      sec.tbody.appendChild(tr);
    };

    rows.forEach((r, i) => {
      const tr = document.createElement("tr");
      tr.style.background = i % 2 ? accent.soft : "#fff";
      tr.innerHTML =
        `<td style="padding:5px 6px;text-align:center;color:#9a8a62;font-size:10px;border-top:1px solid #efe7d4">${i + 1}</td>` +
        cols
          .map((c) => {
            const v = r[c];
            const num = typeof v === "number";
            const body = num && PERCENT.test(c) ? percentCell(v, accent.main) : esc(cellText(c, v));
            const never = v === "Never" ? `color:${C.red};font-style:italic;` : "";
            return `<td style="padding:5px 8px;border-top:1px solid #efe7d4;${num ? "text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;" : ""}${toneOf(c, v)}${never}">${body}</td>`;
          })
          .join("");
      place(tr);
    });

    // Totals row
    if (Object.keys(sums).length && rows.length > 1) {
      const tr = document.createElement("tr");
      tr.style.cssText = `background:linear-gradient(90deg,#fff4cf,#f6e3a6);`;
      tr.innerHTML =
        `<td style="padding:7px 6px;border-top:2px solid ${C.gold}"></td>` +
        cols
          .map((c, i) => {
            if (c in sums)
              return `<td style="padding:7px 8px;border-top:2px solid ${C.gold};text-align:right;white-space:nowrap;font-weight:800;color:${MONEY.test(c) && BAD.test(c) ? C.red : C.deep}">${esc(cellText(c, sums[c]))}</td>`;
            return `<td style="padding:7px 8px;border-top:2px solid ${C.gold};font-weight:800;color:${C.deep}">${i === 0 ? "மொத்தம் · Total" : ""}</td>`;
          })
          .join("");
      place(tr);
    }
  }

  try {
    const opts = { quality: 0.92, pixelRatio: 3, backgroundColor: "#ffffff", width: W, height: H, fontEmbedCSS };
    // Throw-away first draw: browsers often paint before the inlined fonts
    // are ready, so the first picture would come out in the fallback font.
    if (pages.length) await toJpeg(pages[0], { ...opts, pixelRatio: 0.3 });
    for (let i = 0; i < pages.length; i++) {
      const pn = pages[i].querySelector("[data-pn]");
      if (pn) pn.textContent = `${i + 1} / ${pages.length}`;
      const img = await toJpeg(pages[i], opts);
      if (i > 0) doc.addPage();
      doc.addImage(img, "JPEG", 0, 0, pw, ph);
    }
  } finally {
    host.remove();
  }
  return doc;
}
