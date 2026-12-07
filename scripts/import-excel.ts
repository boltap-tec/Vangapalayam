/**
 * Restore data from the AppSheet Excel export into Supabase.
 *
 *   npm run import -- "C:\Users\USER\Downloads\Entry (1).xlsx"
 *
 * Safe to run again: rows are upserted by Ref_Number / Receipt_No.
 * Env (from .env.local): NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 *   SUPER_ADMIN_PHONES (comma separated, become super users),
 *   PHOTOS_DIR (optional folder with Main_Data_Images photos, default ../photos)
 */
import { config } from "dotenv";
import * as fs from "node:fs";
import * as path from "node:path";
import * as XLSX from "xlsx";
import { adminClient, ensureUser } from "../src/lib/admin";
import { normalizePhone } from "../src/lib/auth-utils";

config({ path: path.resolve(__dirname, "../.env.local") });

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error("Usage: npm run import -- <path to Excel file>");
  process.exit(1);
}

const KULAM_ORDER = [
  "அந்துவன் குலம்",
  "செல்லம் குலம்",
  "வெண்டுவன் குலம்(மண் )",
  "வெண்டுவன் குலம்(ஆரியூர் )",
  "காடை குலம்- Grp K",
  "காடை குலம்- Grp P",
  "மணியன் குலம்",
  "கண்ணந்தை குலம்",
  "பண்ணை குலம்-Grp1",
  "பண்ணை குலம்-Grp2",
  "புலியூர் பெருங்குடி",
  "வாங்கல் பெருங்குடி",
  "விளையன் குலம்",
  "பொருள்தந்த குலம்",
  "செங்கண்ணன்",
  "இதர கூட்டம்",
];

type Row = Record<string, unknown>;

function sheet(wb: XLSX.WorkBook, name: string): Row[] {
  const ws = wb.Sheets[name];
  if (!ws) return [];
  return (XLSX.utils.sheet_to_json(ws, { raw: true, defval: null }) as Row[]).filter((r) =>
    Object.values(r).some((v) => v !== null && v !== "")
  );
}

function isoDate(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const d = new Date(s);
  return isNaN(+d) ? null : d.toISOString().slice(0, 10);
}

function mode(v: unknown): "Cash" | "Account" | "UPI" {
  const s = String(v || "cash").trim().toLowerCase();
  if (s.startsWith("acc") || s.includes("bank")) return "Account";
  if (s.includes("upi") || s.includes("gpay")) return "UPI";
  return "Cash";
}

const str = (v: unknown) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim());
const money = (v: unknown) => Number(v) || 0;

async function main() {
  const sb = adminClient();
  const wb = XLSX.readFile(file, { cellDates: false });
  const main = sheet(wb, "Main_Data");
  const entries = sheet(wb, "Entry");
  const income = sheet(wb, "Other_Income");
  console.log(`Excel: ${main.length} members, ${entries.length} receipts, ${income.length} donations`);

  // ---- Kulams ---------------------------------------------------------
  const kulamNames = [...new Set(main.map((r) => str(r.Kulam)).filter(Boolean) as string[])];
  kulamNames.sort((a, b) => {
    const ia = KULAM_ORDER.indexOf(a), ib = KULAM_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  for (const [i, name] of kulamNames.entries()) {
    const prefixes = main.filter((r) => r.Kulam === name).map((r) => String(r.Ref_Number).toUpperCase().replace(/\d+$/, ""));
    const code = prefixes.sort((a, b) => prefixes.filter((x) => x === b).length - prefixes.filter((x) => x === a).length)[0] || "XX";
    const { error } = await sb.from("kulams").upsert({ name, code, sort_order: i + 1 }, { onConflict: "name" });
    if (error) throw error;
  }
  const { data: kulams } = await sb.from("kulams").select("id,name");
  const kulamId = new Map(kulams!.map((k) => [k.name, k.id as number]));
  console.log(`✓ ${kulams!.length} kulams`);

  // ---- Members --------------------------------------------------------
  const memberRows = main.map((r) => ({
    ref_number: String(r.Ref_Number).trim().toUpperCase(),
    name: str(r.Name) || String(r.Ref_Number),
    ref_name: str(r.Ref_Name),
    kulam_id: kulamId.get(String(r.Kulam))!,
    phone: normalizePhone(str(r.Phone_No)) || normalizePhone(r.Mobile_No as number),
    old_tax: money(r.Old_Tax),
    new_tax: money(r.New_Tax),
    remarks: str(r.Remarks),
  }));
  for (let i = 0; i < memberRows.length; i += 200) {
    const { error } = await sb.from("members").upsert(memberRows.slice(i, i + 200), { onConflict: "ref_number" });
    if (error) throw error;
  }
  const { data: members } = await sb.from("members").select("id,ref_number,name,phone,photo_path").range(0, 9999);
  const memberId = new Map(members!.map((m) => [m.ref_number, m.id as string]));
  console.log(`✓ ${members!.length} members (${memberRows.filter((m) => !m.phone).length} without a valid phone)`);

  // ---- Photos ---------------------------------------------------------
  const photosDir = path.resolve(process.env.PHOTOS_DIR || path.resolve(__dirname, "../../photos"));
  if (fs.existsSync(photosDir)) {
    const files = walk(photosDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
    let n = 0;
    for (const r of main) {
      const ref = String(r.Ref_Number).trim().toUpperCase();
      const want = str(r.Photo) ? path.basename(String(r.Photo)).toLowerCase() : null;
      const f =
        files.find((x) => want && path.basename(x).toLowerCase() === want) ||
        files.find((x) => path.basename(x).toUpperCase().startsWith(ref + "."));
      if (!f) continue;
      const id = memberId.get(ref)!;
      const dest = `members/${id}/photo${path.extname(f).toLowerCase()}`;
      const { error } = await sb.storage.from("photos").upload(dest, fs.readFileSync(f), {
        upsert: true,
        contentType: /png$/i.test(f) ? "image/png" : /webp$/i.test(f) ? "image/webp" : "image/jpeg",
      });
      if (error) { console.warn(`  photo ${ref}: ${error.message}`); continue; }
      await sb.from("members").update({ photo_path: dest }).eq("id", id);
      n++;
    }
    console.log(`✓ ${n} photos uploaded from ${photosDir}`);
  } else {
    console.log(`- no photos folder at ${photosDir} (skip)`);
  }

  // ---- Payments -------------------------------------------------------
  const missing = new Set<string>();
  const seen = new Set<number>();
  const payRows = [];
  for (const r of entries) {
    const ref = String(r.Ref_Number || "").trim().toUpperCase();
    const mid = memberId.get(ref);
    const rec = Number(r.Receipt_No);
    const amt = money(r.Amount_Paid);
    if (!mid) { missing.add(ref); continue; }
    if (!rec || !amt) { console.warn(`  skip receipt without number/amount: ${ref}`); continue; }
    if (seen.has(rec)) { console.warn(`  duplicate receipt ${rec} skipped`); continue; }
    seen.add(rec);
    payRows.push({
      receipt_no: rec,
      member_id: mid,
      paid_on: isoDate(r.Date) || "2024-01-01",
      amount: amt,
      mode: mode(r.Mode),
      remarks: str(r.Remarks),
      collector_label: str(r.Useremail),
      legacy_id: str(r.ID),
    });
  }
  for (let i = 0; i < payRows.length; i += 300) {
    const { error } = await sb.from("payments").upsert(payRows.slice(i, i + 300), { onConflict: "receipt_no" });
    if (error) throw error;
  }
  console.log(`✓ ${payRows.length} receipts${missing.size ? ` (unknown refs skipped: ${[...missing].join(", ")})` : ""}`);

  // ---- Donations ------------------------------------------------------
  const donRows = income
    .filter((r) => Number(r.Receipt_No) && money(r.Amount_Paid))
    .map((r) => ({
      receipt_no: Number(r.Receipt_No),
      name: str(r.Name) || "-",
      phone: normalizePhone(r.Mobile_No as number),
      paid_on: isoDate(r.Date) || "2024-01-01",
      amount: money(r.Amount_Paid),
      mode: mode(r.Mode),
      remarks: str(r.Remarks),
      collector_label: str(r.Useremail),
    }));
  if (donRows.length) {
    const { error } = await sb.from("donations").upsert(donRows, { onConflict: "receipt_no" });
    if (error) throw error;
  }
  console.log(`✓ ${donRows.length} donations`);

  // ---- Logins (phone + 1234) -----------------------------------------
  const byPhone = new Map<string, string[]>();
  for (const m of memberRows) if (m.phone) byPhone.set(m.phone, [...(byPhone.get(m.phone) || []), m.name]);
  const supers = (process.env.SUPER_ADMIN_PHONES || "").split(",").map((p) => normalizePhone(p.trim())).filter(Boolean) as string[];
  for (const p of supers) if (!byPhone.has(p)) byPhone.set(p, ["Admin"]);
  let made = 0;
  for (const [phone, names] of byPhone) {
    await ensureUser(sb, phone, {
      display_name: names.join(" / "),
      role: supers.includes(phone) ? "super" : "member",
    });
    made++;
    if (made % 25 === 0) process.stdout.write(`  logins ${made}/${byPhone.size}\r`);
  }
  console.log(`✓ ${byPhone.size} logins ready (password 1234). Super: ${supers.join(", ") || "none — set SUPER_ADMIN_PHONES"}`);

  // ---- Check totals ---------------------------------------------------
  const { data: tot } = await sb.from("kulam_summary").select("paid_tax,pending_tax");
  const paid = tot!.reduce((a, k) => a + Number(k.paid_tax), 0);
  const pending = tot!.reduce((a, k) => a + Number(k.pending_tax), 0);
  console.log(`\nTotals now: paid ₹${paid.toLocaleString("en-IN")}, pending ₹${pending.toLocaleString("en-IN")}`);
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );
}

main().catch((e) => {
  console.error("\n✗ Import failed:", e.message || e);
  process.exit(1);
});
