import { timingSafeEqual } from "node:crypto";
import * as XLSX from "xlsx";
import { adminClient } from "@/lib/admin";

/**
 * Full backup of every table as one Excel file (one sheet per table).
 *
 * Who may call it:
 *  - the nightly Google Apps Script, sending header  x-backup-key: <BACKUP_SECRET>
 *  - a signed-in super admin, sending  Authorization: Bearer <access token>
 * Everyone else gets 401/403.
 */

// Sheet name → table/view. The first sheet is a readable summary; the rest are raw tables.
const SHEETS: [string, string, string][] = [
  ["Member_Summary", "member_summary", "ref_number"],
  ["members", "members", "id"],
  ["payments", "payments", "id"],
  ["old_payments", "old_payments", "id"],
  ["donations", "donations", "id"],
  ["kulams", "kulams", "id"],
  ["profiles", "profiles", "user_id"],
  ["settings", "settings", "key"],
  ["announcements", "announcements", "id"],
  ["audit_log", "audit_log", "id"],
];

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function istDate() {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

export async function GET(req: Request) {
  let sb;
  try {
    sb = adminClient();
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }

  // Trim: a key pasted into Vercel often picks up a stray space or line break
  const secret = (process.env.BACKUP_SECRET || "").trim().replace(/^["']|["']$/g, "");
  const key = (req.headers.get("x-backup-key") || "").trim();
  let allowed = secret.length >= 24 && key !== "" && sameSecret(key, secret);

  if (!allowed) {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return Response.json({ error: "Not allowed" }, { status: 401 });
    const { data: who } = await sb.auth.getUser(token);
    if (!who.user) return Response.json({ error: "Not allowed" }, { status: 401 });
    const { data: me } = await sb.from("profiles").select("role").eq("user_id", who.user.id).maybeSingle();
    if (me?.role !== "super") return Response.json({ error: "Forbidden" }, { status: 403 });
    allowed = true;
  }

  const wb = XLSX.utils.book_new();
  const counts: Record<string, number> = {};
  for (const [sheet, table, order] of SHEETS) {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select("*").order(order).range(from, from + 999);
      if (error) return Response.json({ error: `${table}: ${error.message}` }, { status: 500 });
      rows.push(...(data as Record<string, unknown>[]));
      if (!data || data.length < 1000) break;
    }
    counts[sheet] = rows.length;
    // Arrays / JSON (kulam_ids, audit old/new data) as text so Excel can hold them
    const flat = rows.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v !== null && typeof v === "object" ? JSON.stringify(v) : v]))
    );
    XLSX.utils.book_append_sheet(wb, flat.length ? XLSX.utils.json_to_sheet(flat) : XLSX.utils.aoa_to_sheet([["(empty)"]]), sheet);
  }

  const info = [["Vangapalayam temple backup"], ["Created (UTC)", new Date().toISOString()], [], ["Sheet", "Rows"], ...Object.entries(counts)];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(info), "About");

  const buf = XLSX.write(wb, { bookType: "xlsx", type: "buffer", compression: true }) as Buffer;
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="Vangapalayam-backup-${istDate()}.xlsx"`,
      "cache-control": "no-store",
      "x-backup-rows": JSON.stringify(counts),
    },
  });
}
