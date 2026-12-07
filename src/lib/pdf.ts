// PDF export that renders Tamil correctly: each A4 page is laid out by the
// browser (which shapes Tamil script properly), captured as an image and
// placed into the PDF. Loaded on demand only when someone exports.
import { jsPDF } from "jspdf";
import { toJpeg } from "html-to-image";

type Row = Record<string, unknown>;

const MONEY = /amount|tax|paid|pending|due|cleared|total|cash|account|upi/i;

function cell(k: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return MONEY.test(k) ? "₹" + v.toLocaleString("en-IN") : v.toLocaleString("en-IN");
  return String(v);
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function buildPdf(title: string, sheets: Record<string, Row[]>): Promise<jsPDF> {
  const entries = Object.entries(sheets).filter(([, rows]) => rows.length);
  const wide = entries.some(([, rows]) => Object.keys(rows[0]).length > 6);
  const W = wide ? 1123 : 794;
  const H = wide ? 794 : 1123;
  const doc = new jsPDF({ orientation: wide ? "landscape" : "portrait", unit: "pt", format: "a4", compress: true });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const font = getComputedStyle(document.body).fontFamily;
  const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-20000px;top:0;z-index:-1;";
  document.body.appendChild(host);

  const pages: HTMLDivElement[] = [];
  const newPage = (sheet: string, cols: string[]) => {
    const page = document.createElement("div");
    page.style.cssText = `width:${W}px;height:${H}px;box-sizing:border-box;padding:36px 40px;background:#fff;color:#2b0a0a;font-family:${font};overflow:hidden;`;
    page.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #8b1e1e;padding-bottom:10px;margin-bottom:14px">
        <div>
          <div style="font-size:20px;font-weight:800;color:#8b1e1e">🛕 வாங்கப்பாளையம் திருக்கோவில்</div>
          <div style="font-size:15px;font-weight:700;margin-top:2px">${esc(title)}${sheet && sheet !== title ? " · " + esc(sheet.replace(/_/g, " ")) : ""}</div>
        </div>
        <div style="font-size:11px;color:#7c5a3a;text-align:right">${today}<br><span data-pn></span></div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;line-height:1.35">
        <thead><tr>${cols
          .map((c) => `<th style="background:#fdf0dc;color:#5a1010;text-align:left;padding:6px 7px;border:1px solid #ecd9bd;font-weight:700">${esc(c.replace(/_/g, " "))}</th>`)
          .join("")}</tr></thead>
        <tbody></tbody>
      </table>`;
    host.appendChild(page);
    pages.push(page);
    return page.querySelector("tbody") as HTMLTableSectionElement;
  };

  for (const [sheet, rows] of entries) {
    const cols = Object.keys(rows[0]);
    let body = newPage(sheet, cols);
    rows.forEach((r, i) => {
      const tr = document.createElement("tr");
      tr.style.background = i % 2 ? "#fffaf2" : "#fff";
      tr.innerHTML = cols
        .map((c) => {
          const v = r[c];
          const num = typeof v === "number";
          return `<td style="padding:5px 7px;border:1px solid #f0e2cc;${num ? "text-align:right;white-space:nowrap;" : ""}">${esc(cell(c, v))}</td>`;
        })
        .join("");
      body.appendChild(tr);
      const page = pages[pages.length - 1];
      if (page.scrollHeight > H && body.children.length > 1) {
        body.removeChild(tr);
        body = newPage(sheet, cols);
        body.appendChild(tr);
      }
    });
  }

  try {
    for (let i = 0; i < pages.length; i++) {
      const pn = pages[i].querySelector("[data-pn]");
      if (pn) pn.textContent = `${i + 1} / ${pages.length}`;
      const img = await toJpeg(pages[i], { quality: 0.85, pixelRatio: 1.7, backgroundColor: "#ffffff", width: W, height: H });
      if (i > 0) doc.addPage();
      doc.addImage(img, "JPEG", 0, 0, pw, ph);
    }
    if (!pages.length) doc.text("—", 40, 60);
  } finally {
    host.remove();
  }
  return doc;
}
