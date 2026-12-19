const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function rupees(n: number | string | null | undefined) {
  const v = Number(n || 0);
  return `₹${inr.format(v)}`;
}

export function num(n: number | string | null | undefined) {
  return inr.format(Number(n || 0));
}

export function fmtDate(d: string | Date | null | undefined) {
  if (!d) return "-";
  const dt = typeof d === "string" ? new Date(d.length === 10 ? d + "T00:00:00" : d) : d;
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${dt.getFullYear()}`;
}

export function todayISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function pct(part: number, total: number) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((part / total) * 100)));
}

export function initials(name?: string | null) {
  if (!name) return "?";
  const parts = name.replace(/[.\-]/g, " ").trim().split(/\s+/);
  return (parts[0]?.[0] || "?") + (parts[1]?.[0] || "");
}

/** yyyy-mm-dd for file names */
export const todayStamp = () => todayISO();

/** "name .place" / "name  place" in the book → name on one line, the rest below it. */
export function splitDonorName(raw: string): [string, string] {
  const s = raw.trim();
  const m = /\s+\.\s*|\.\s+|\s{2,}/.exec(s);
  // Short first part = an initial such as "K. Subramani", not a name
  if (m && m.index >= 4) return [s.slice(0, m.index).trim(), s.slice(m.index + m[0].length).replace(/\s+/g, " ").trim()];
  return [s.replace(/\s+/g, " "), ""];
}
