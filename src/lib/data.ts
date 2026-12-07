import { supabase } from "./supabase";
import type { DirectoryMember, MemberSummary, PaymentDetail } from "./types";
import { fmtDate } from "./format";

/** Supabase returns max 1000 rows per request; page through everything. */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return out;
}

export function loadMembers() {
  return fetchAll<MemberSummary>((a, b) =>
    supabase().from("member_summary").select("*").order("ref_number").range(a, b)
  );
}

export function loadDirectory() {
  return fetchAll<DirectoryMember>((a, b) =>
    supabase().from("member_directory").select("*").order("ref_number").range(a, b)
  );
}

export function loadPayments(filter?: { from?: string; to?: string; kulamId?: number; memberId?: string }) {
  return fetchAll<PaymentDetail>((a, b) => {
    let q = supabase().from("payment_details").select("*");
    if (filter?.from) q = q.gte("paid_on", filter.from);
    if (filter?.to) q = q.lte("paid_on", filter.to);
    if (filter?.kulamId) q = q.eq("kulam_id", filter.kulamId);
    if (filter?.memberId) q = q.eq("member_id", filter.memberId);
    return q.order("paid_on", { ascending: false }).order("receipt_no", { ascending: false }).range(a, b);
  });
}

let bankCache: string | null = null;
export async function bankDetails(): Promise<string> {
  if (bankCache !== null) return bankCache;
  const { data } = await supabase().from("settings").select("value").eq("key", "bank_details").maybeSingle();
  const v: string = data?.value ?? "";
  bankCache = v;
  return v;
}

export function taxMessage(m: MemberSummary, payments: PaymentDetail[], bank: string, last?: PaymentDetail) {
  const lines = payments
    .slice()
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on))
    .map((p) => `${fmtDate(p.paid_on)}, Rec_No:${p.receipt_no}, Rs.${Number(p.amount)}`);
  return [
    `Ref Number ${m.ref_number}, திரு/திருமதி ${m.name}, வாங்கப்பாளையம் கோவில் வரி விபரம் -`,
    `பழைய வரி Rs.${Number(m.old_tax)}/-`,
    `புதிய வரி Rs.${Number(m.new_tax)}/-`,
    `செலுத்திய வரி Rs.${Number(m.paid_tax)}/-`,
    `நிலுவை வரி Rs.${Number(m.pending_tax)}/-.`,
    "",
    "வரியை தவணை முறையிலோ அல்லது மொத்தமாகவோ கொடுக்குமாறு அன்புடன் கேட்டுக்கொள்கிறோம். உங்களின் ஒத்துழைப்புக்கு நன்றி. அனைவரின் ஒத்துழைப்பே நம் வாங்கப்பாளையம் திருக்கோவில் பணி சிறப்பாக நடைபெற உதவும். நன்றி.",
    "",
    bank ? `Those willing to pay by account can pay directly to the temple account.\n${bank}` : "",
    "",
    "Paid Receipt Details:",
    lines.length ? lines.join("\n") : "No entries found",
    last ? `\nLast Rec No-${last.receipt_no} Date:${fmtDate(last.paid_on)} Amount Paid Rs.${Number(last.amount)}/-  ${last.mode}` : "",
  ]
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n");
}

export function donationMessage(d: { name: string; receipt_no: number; paid_on: string; amount: number }) {
  return [
    `திரு/திருமதி ${d.name} அவர்களே,`,
    "நீங்கள் வாங்கப்பாளையம் திருக்கோவிலின் புனித பணிகள் சிறப்பாக நடைபெற நன்கொடை வழங்கியதற்காக, எங்கள் கோவில் நிர்வாகம் சார்பாக மனமார்ந்த நன்றியை தெரிவித்துக்கொள்கிறோம்.",
    "",
    "இனிய அருளும் ஆசீர்வாதமும் உங்கள் குடும்பத்தில் எப்போதும் நிலவட்டும்.",
    "",
    "Receipt Details:",
    `Rec_No-${d.receipt_no}, Date: ${fmtDate(d.paid_on)}    Amount Paid: Rs. ${Number(d.amount)}/-`,
  ].join("\n");
}

export function whatsappUrl(phone: string | null | undefined, text: string) {
  const p = phone ? `91${phone}` : "";
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

export async function exportExcel(filename: string, sheets: Record<string, Record<string, unknown>[]>) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}
