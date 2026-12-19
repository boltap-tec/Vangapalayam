import { supabase } from "./supabase";
import type { DirectoryMember, MemberSummary, PaymentDetail } from "./types";
import { fmtDate } from "./format";

/** Supabase returns max 1000 rows per request; page through everything. */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const size = 1000;
  const page = async (i: number) => {
    const { data, error } = await build(i * size, i * size + size - 1);
    if (error) throw new Error(error.message);
    return data || [];
  };
  const out: T[] = await page(0);
  if (out.length < size) return out;
  // More rows: fetch the following pages 4 at a time instead of one after another.
  for (let next = 1; ; next += 4) {
    const batch = await Promise.all([0, 1, 2, 3].map((k) => page(next + k)));
    for (const rows of batch) out.push(...rows);
    if (batch.some((rows) => rows.length < size)) return out;
  }
}

export function loadMembers() {
  return fetchAll<MemberSummary>((a, b) =>
    supabase().from("member_summary").select("*").order("ref_number").range(a, b)
  );
}

/** Only the columns the members list shows (about half of member_summary's columns). */
const LIST_COLUMNS =
  "id,ref_number,name,ref_name,kulam_id,kulam_name,phone,photo_path,active,old_tax,new_tax,old_paid,new_paid,old_pending,new_pending";
export function loadMemberList() {
  return fetchAll<MemberSummary>((a, b) => supabase().from("member_summary").select(LIST_COLUMNS).order("ref_number").range(a, b).overrideTypes<MemberSummary[]>());
}

/** Active members with what Reports needs (list columns + last payment date). */
export function loadReportMembers() {
  return fetchAll<MemberSummary>((a, b) =>
    supabase().from("member_summary").select(`${LIST_COLUMNS},last_paid_on`).eq("active", true).order("ref_number").range(a, b).overrideTypes<MemberSummary[]>()
  );
}

/** Active members of one kulam (for the collect page). */
export function loadKulamMembers(kulamId: number) {
  return fetchAll<MemberSummary>((a, b) =>
    supabase().from("member_summary").select("*").eq("kulam_id", kulamId).eq("active", true).order("ref_number").range(a, b)
  );
}

/** Only members with old tax due (filtered on the server). */
export function loadOldTaxMembers() {
  return fetchAll<MemberSummary>((a, b) =>
    supabase().from("member_summary").select("*").eq("active", true).gt("old_tax", 0).order("ref_number").range(a, b)
  );
}

export function loadDirectory() {
  return fetchAll<DirectoryMember>((a, b) =>
    supabase().from("member_directory").select("*").order("ref_number").range(a, b)
  );
}

/** "new" = current tax receipt book (payments); "old" = old tax receipt book (old_payments). */
export type Book = "new" | "old";
export const BOOK_TABLE: Record<Book, string> = { new: "payments", old: "old_payments" };

export function loadPayments(filter?: { from?: string; to?: string; kulamId?: number; memberId?: string }, book: Book = "new") {
  return fetchAll<PaymentDetail>((a, b) => {
    let q = supabase().from(book === "old" ? "old_payment_details" : "payment_details").select("*");
    if (filter?.from) q = q.gte("paid_on", filter.from);
    if (filter?.to) q = q.lte("paid_on", filter.to);
    if (filter?.kulamId) q = q.eq("kulam_id", filter.kulamId);
    if (filter?.memberId) q = q.eq("member_id", filter.memberId);
    return q.order("paid_on", { ascending: false }).order("receipt_no", { ascending: false }).range(a, b);
  });
}

// ---- message wording: super can change it on /settings (settings key "msg_templates") ----

/** Editable message wording. {placeholders} are filled in when a message is made. */
export type MsgTemplates = {
  donation: string;
  taxHeader: string;
  taxNote: string;
  taxBank: string;
  receiptSms: string;
};
export const MSG_KEY = "msg_templates";
export const DEFAULT_MSG: MsgTemplates = {
  donation: [
    "திரு/திருமதி {name} அவர்களே,",
    "நீங்கள் வாங்கப்பாளையம் திருக்கோவிலின் புனித பணிகள் சிறப்பாக நடைபெற நன்கொடை வழங்கியதற்காக, எங்கள் கோவில் நிர்வாகம் சார்பாக மனமார்ந்த நன்றியை தெரிவித்துக்கொள்கிறோம்.",
    "",
    "இனிய அருளும் ஆசீர்வாதமும் உங்கள் குடும்பத்தில் எப்போதும் நிலவட்டும்.",
    "",
    "Receipt Details:",
    "Rec_No-{receipt_no}, Date: {date}    Amount Paid: Rs. {amount}/-",
  ].join("\n"),
  taxHeader: "Ref Number {ref}, திரு/திருமதி {name}, வாங்கப்பாளையம் கோவில் வரி விபரம் -",
  taxNote:
    "வரியை தவணை முறையிலோ அல்லது மொத்தமாகவோ கொடுக்குமாறு அன்புடன் கேட்டுக்கொள்கிறோம். உங்களின் ஒத்துழைப்புக்கு நன்றி. அனைவரின் ஒத்துழைப்பே நம் வாங்கப்பாளையம் திருக்கோவில் பணி சிறப்பாக நடைபெற உதவும். நன்றி.",
  taxBank: "Those willing to pay by account can pay directly to the temple account.",
  receiptSms: [
    "வாங்கப்பாளையம் கோவில்: {name} ({ref})",
    "{book}ரசீது #{receipt_no}, {date}, Rs.{amount} பெறப்பட்டது.",
    "நிலுவை Rs.{pending}{old_pending}. நன்றி.",
  ].join("\n"),
};

let msgCache: MsgTemplates = DEFAULT_MSG;
let msgLoad: Promise<MsgTemplates> | null = null;
let bankCache: string | null = null;

/** Load the saved wording once (the app calls this at sign-in); messages fall back to the defaults. */
export function loadMsgTemplates(force = false): Promise<MsgTemplates> {
  if (force) msgLoad = null;
  msgLoad ??= Promise.resolve(supabase().from("settings").select("value").eq("key", MSG_KEY).maybeSingle()).then(({ data }) => {
    try {
      const saved = data?.value ? (JSON.parse(data.value) as Partial<MsgTemplates>) : {};
      msgCache = { ...DEFAULT_MSG, ...Object.fromEntries(Object.entries(saved).filter(([, v]) => typeof v === "string" && v.trim())) };
    } catch {
      msgCache = DEFAULT_MSG;
    }
    return msgCache;
  });
  return msgLoad;
}
export const msgTemplates = () => msgCache;

/** After saving on /settings: use the new wording straight away. */
export function setMsgCache(m: MsgTemplates, bank?: string) {
  msgCache = m;
  msgLoad = Promise.resolve(m);
  if (bank !== undefined) bankCache = bank;
}

/** Fill {name}, {amount}… in a template. Unknown {words} are left as they are. */
export function fillTemplate(tpl: string, vars: Record<string, string | number>) {
  return tpl.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
}

export async function bankDetails(): Promise<string> {
  if (bankCache !== null) return bankCache;
  const [{ data }] = await Promise.all([
    supabase().from("settings").select("value").eq("key", "bank_details").maybeSingle(),
    loadMsgTemplates(),
  ]);
  const v: string = data?.value ?? "";
  bankCache = v;
  return v;
}

const recLines = (ps: PaymentDetail[]) =>
  ps
    .slice()
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on))
    .map((p) => `${fmtDate(p.paid_on)}, Rec_No:${p.receipt_no}, Rs.${Number(p.amount)}`);

export function taxMessage(
  m: MemberSummary,
  payments: PaymentDetail[],
  bank: string,
  last?: PaymentDetail,
  oldPayments: PaymentDetail[] = [],
  lastBook: Book = "new",
  tpl: MsgTemplates = msgCache
) {
  const lines = recLines(payments);
  const oldLines = recLines(oldPayments);
  const hasOld = Number(m.old_tax) > 0;
  const vars = { name: m.name, ref: m.ref_number };
  return [
    fillTemplate(tpl.taxHeader, vars),
    "",
    `*புதிய வரி*`,
    `புதிய வரி Rs.${Number(m.new_tax)}/-`,
    `செலுத்தப்பட்டது Rs.${Number(m.new_paid)}/-`,
    `நிலுவை Rs.${Number(m.new_pending)}/-`,
    hasOld ? "" : null,
    hasOld ? `*பழைய வரி (தனி கணக்கு)*` : null,
    hasOld ? `பழைய வரி Rs.${Number(m.old_tax)}/-` : null,
    hasOld ? `செலுத்தப்பட்டது Rs.${Number(m.old_paid)}/-` : null,
    hasOld ? `நிலுவை Rs.${Number(m.old_pending)}/-` : null,
    "",
    fillTemplate(tpl.taxNote, vars),
    "",
    bank ? `${fillTemplate(tpl.taxBank, vars)}\n${bank}` : "",
    "",
    "New Tax Receipt Details:",
    lines.length ? lines.join("\n") : "No entries found",
    hasOld ? "" : null,
    hasOld ? "Old Tax Receipt Details:" : null,
    hasOld ? (oldLines.length ? oldLines.join("\n") : "No entries found") : null,
    last
      ? `\nLast ${lastBook === "old" ? "Old Tax " : ""}Rec No-${last.receipt_no} Date:${fmtDate(last.paid_on)} Amount Paid Rs.${Number(last.amount)}/-  ${last.mode}`
      : "",
  ]
    .filter((l): l is string => l !== null)
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n");
}

/** Short receipt for SMS (Tamil SMS is billed per 70 characters, so keep it brief). */
export function receiptSms(m: MemberSummary, p: PaymentDetail, book: Book = "new", tpl: MsgTemplates = msgCache) {
  const hasOld = Number(m.old_tax) > 0;
  return fillTemplate(tpl.receiptSms, {
    name: m.name,
    ref: m.ref_number,
    book: book === "old" ? "பழைய வரி " : "",
    receipt_no: p.receipt_no,
    date: fmtDate(p.paid_on),
    amount: Number(p.amount),
    mode: p.mode,
    pending: Number(m.new_pending),
    old_pending: hasOld ? `, பழைய நிலுவை Rs.${Number(m.old_pending)}` : "",
  });
}

export function smsUrl(phone: string | null | undefined, text: string) {
  return `sms:${phone ? `+91${phone}` : ""}?body=${encodeURIComponent(text)}`;
}

/** sms: links open the phone's Messages app; no new tab, on the web or in the Android app. */
export function openSms(url: string) {
  window.location.href = url;
}

export function donationMessage(
  d: { name: string; receipt_no: number; paid_on: string; amount: number; mode?: string | null },
  tpl: MsgTemplates = msgCache
) {
  return fillTemplate(tpl.donation, {
    name: d.name,
    receipt_no: d.receipt_no,
    date: fmtDate(d.paid_on),
    amount: Number(d.amount),
    mode: d.mode ?? "",
  });
}

type CapPlugins = {
  Filesystem?: { writeFile(o: { path: string; data: string; directory: string }): Promise<{ uri: string }> };
  Share?: { share(o: { title?: string; files?: string[]; dialogTitle?: string }): Promise<unknown> };
};
type Cap = { isNativePlatform?: () => boolean; Plugins?: CapPlugins };
/** The Android app (Capacitor) injects window.Capacitor into the live site. */
function cap(): Cap | null {
  const c = (globalThis as { Capacitor?: Cap }).Capacitor;
  return c?.isNativePlatform?.() ? c : null;
}
export const isApp = () => !!cap();

/** Open WhatsApp / external links: a new tab on the web, the real app inside the Android app. */
export function openExternal(url: string) {
  if (cap()) window.location.href = url;
  else window.open(url, "_blank");
}

export function whatsappUrl(phone: string | null | undefined, text: string) {
  const p = phone ? `91${phone}` : "";
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

export type ExportKind = "xlsx" | "pdf";

/**
 * File name for an export: <kulam>_<what it is>_<date or range>,
 * e.g. "அந்துவன்-குலம்_pending_2026-12-09". No kulam chosen = "all-kulams".
 */
export function exportName(kulam: string | null | undefined, nature: string, when?: string) {
  const clean = (x: string) => x.normalize("NFC").replace(/[\\/:*?"<>|()[\]]+/g, " ").trim().replace(/\s+/g, "-");
  const today = new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return [kulam ? clean(kulam) : "all-kulams", clean(nature), when ? clean(when) : stamp].filter(Boolean).join("_");
}

/** Export the same data as Excel or PDF. `base` is the file name without extension. */
export async function exportFile(kind: ExportKind, base: string, sheets: Record<string, Record<string, unknown>[]>, title?: string) {
  if (kind === "xlsx") return exportExcel(`${base}.xlsx`, sheets);
  const { buildPdf } = await import("./pdf");
  const filename = `${base}.pdf`;
  const doc = await buildPdf(title || base, sheets);
  const c = cap();
  if (c?.Plugins?.Filesystem && c.Plugins.Share) {
    const data = (doc.output("datauristring") as string).split(",")[1];
    const { uri } = await c.Plugins.Filesystem.writeFile({ path: filename, data, directory: "CACHE" });
    await c.Plugins.Share.share({ title: filename, files: [uri], dialogTitle: filename });
    return;
  }
  doc.save(filename);
}

/** Save a downloaded file: share sheet in the Android app, normal download on the web. */
export async function saveBlob(filename: string, blob: Blob) {
  const c = cap();
  if (c?.Plugins?.Filesystem && c.Plugins.Share) {
    const data = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(",")[1]);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
    const { uri } = await c.Plugins.Filesystem.writeFile({ path: filename, data, directory: "CACHE" });
    await c.Plugins.Share.share({ title: filename, files: [uri], dialogTitle: filename });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** True when a share list will open; false when shareFiles can only download. */
export const canShareFiles = (files: File[]) => !!(cap()?.Plugins?.Filesystem && cap()?.Plugins?.Share) || !!navigator.canShare?.({ files });

/**
 * Send files to WhatsApp etc.: the app's share sheet on Android, the browser's own
 * share sheet where it can send files, otherwise they are downloaded.
 */
export async function shareFiles(files: File[]) {
  const c = cap();
  if (c?.Plugins?.Filesystem && c.Plugins.Share) {
    const uris: string[] = [];
    for (const f of files) {
      const data = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(",")[1]);
        r.onerror = () => rej(r.error);
        r.readAsDataURL(f);
      });
      uris.push((await c.Plugins.Filesystem.writeFile({ path: f.name, data, directory: "CACHE" })).uri);
    }
    await c.Plugins.Share.share({ files: uris, dialogTitle: files[0].name });
    return;
  }
  if (navigator.canShare?.({ files })) return navigator.share({ files });
  for (const f of files) await saveBlob(f.name, f);
}

/** Super admin: download the full backup (every table) as Excel. */
export async function downloadBackup() {
  const { data: s } = await supabase().auth.getSession();
  const res = await fetch("/api/backup", { headers: { authorization: `Bearer ${s.session?.access_token}` }, cache: "no-store" });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `Backup failed (${res.status})`);
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || "Vangapalayam-backup.xlsx";
  await saveBlob(name, await res.blob());
}

export async function exportExcel(filename: string, sheets: Record<string, Record<string, unknown>[]>) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name.slice(0, 31));
  }
  const c = cap();
  if (c?.Plugins?.Filesystem && c.Plugins.Share) {
    // Android app: save to cache and open the share sheet (WhatsApp, Drive, Files…)
    const data = XLSX.write(wb, { bookType: "xlsx", type: "base64" }) as string;
    const { uri } = await c.Plugins.Filesystem.writeFile({ path: filename, data, directory: "CACHE" });
    await c.Plugins.Share.share({ title: filename, files: [uri], dialogTitle: filename });
    return;
  }
  XLSX.writeFile(wb, filename);
}

export interface ReportTotals {
  total: number;
  receipts: number;
  payers: number;
  first: string | null;
  modes: Record<"Cash" | "Account" | "UPI", number>;
  monthly: { month: string; mode: string; amount: number }[];
  collectors: { name: string | null; amount: number; count: number }[];
}

/**
 * Collection totals for a date range (and optionally one kulam), added up in the
 * database by report_totals() from supabase/fast-totals.sql. Until that SQL has been
 * run, falls back to downloading the payments and adding them up here.
 */
export async function reportTotals(from: string | null, to: string | null, kulamId: number | null): Promise<ReportTotals> {
  const { data, error } = await supabase().rpc("report_totals", { p_from: from || null, p_to: to || null, p_kulam: kulamId });
  if (!error && data) {
    const d = data as ReportTotals;
    return {
      total: Number(d.total),
      receipts: Number(d.receipts),
      payers: Number(d.payers),
      first: d.first,
      modes: { Cash: Number(d.modes.Cash), Account: Number(d.modes.Account), UPI: Number(d.modes.UPI) },
      monthly: (d.monthly || []).map((x) => ({ ...x, amount: Number(x.amount) })),
      collectors: (d.collectors || []).map((x) => ({ ...x, amount: Number(x.amount), count: Number(x.count) })),
    };
  }
  const ps = await loadPayments({ from: from || undefined, to: to || undefined, kulamId: kulamId || undefined });
  const out: ReportTotals = { total: 0, receipts: ps.length, payers: new Set(ps.map((p) => p.member_id)).size, first: null, modes: { Cash: 0, Account: 0, UPI: 0 }, monthly: [], collectors: [] };
  const months = new Map<string, number>();
  const coll = new Map<string, { amount: number; count: number }>();
  for (const p of ps) {
    const a = Number(p.amount);
    out.total += a;
    out.modes[p.mode as "Cash"] = (out.modes[p.mode as "Cash"] || 0) + a;
    if (!out.first || p.paid_on < out.first) out.first = p.paid_on;
    const mk = `${p.paid_on.slice(0, 7)}|${p.mode}`;
    months.set(mk, (months.get(mk) || 0) + a);
    const c = coll.get(p.collector_name || "") || { amount: 0, count: 0 };
    c.amount += a;
    c.count++;
    coll.set(p.collector_name || "", c);
  }
  out.monthly = [...months].map(([k, amount]) => ({ month: k.split("|")[0], mode: k.split("|")[1], amount }));
  out.collectors = [...coll].map(([name, c]) => ({ name: name || null, ...c })).sort((a, b) => b.amount - a.amount);
  return out;
}
