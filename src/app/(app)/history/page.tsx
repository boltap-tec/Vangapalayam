"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Lock, RotateCcw, Search } from "lucide-react";
import { useApp } from "@/components/Providers";
import { Empty, ListSkeleton, PageHeader, Segmented } from "@/components/ui";
import { LoginHistory } from "@/components/LoginHistory";
import { loadMembers } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { supabase } from "@/lib/supabase";

interface AuditRow {
  id: number;
  table_name: string;
  row_id: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  done_by: string | null;
  done_by_name: string | null;
  done_at: string;
}

type Kind = "all" | "payments" | "old_payments" | "members" | "profiles" | "donations" | "announcements" | "contacts" | "questions" | "replies";
type Act = "changes" | "UPDATE" | "DELETE" | "INSERT";

const TABLE: Record<string, [string, string, string]> = {
  payments: ["🪔", "புதிய வரி ரசீது", "New tax receipt"],
  old_payments: ["🕰️", "பழைய வரி ரசீது", "Old tax receipt"],
  members: ["👤", "உறுப்பினர் / வரி", "Member / tax"],
  profiles: ["🔑", "பயனர் / பொறுப்பு", "Login / role"],
  donations: ["🙏", "நன்கொடை", "Donation"],
  announcements: ["📢", "அறிவிப்பு", "Notice"],
  contacts: ["📇", "தொடர்பு", "Contact"],
  life_events: ["🕯️", "பிறப்பு / இறப்பு", "Birth / death"],
  questions: ["💬", "கேள்வி / பிரச்சனை", "Question / problem"],
  replies: ["↩️", "பதில்", "Reply"],
  kulams: ["🏛️", "குலம்", "Kulam"],
  settings: ["⚙️", "அமைப்பு", "Setting"],
};

const FIELD: Record<string, [string, string]> = {
  receipt_no: ["ரசீது எண்", "Receipt no"],
  amount: ["தொகை", "Amount"],
  paid_on: ["தேதி", "Date"],
  mode: ["முறை", "Mode"],
  remarks: ["குறிப்பு", "Remarks"],
  old_tax: ["பழைய வரி", "Old tax"],
  new_tax: ["புதிய வரி", "New tax"],
  name: ["பெயர்", "Name"],
  ref_name: ["குடும்ப பெயர்", "Family name"],
  ref_number: ["குறிப்பு எண்", "Ref no"],
  phone: ["கைபேசி", "Phone"],
  photo_path: ["புகைப்படம்", "Photo"],
  active: ["செயலில்", "Active"],
  kulam_id: ["குலம்", "Kulam"],
  member_id: ["உறுப்பினர்", "Member"],
  role: ["பொறுப்பு", "Role"],
  kulam_ids: ["குலங்கள்", "Kulams"],
  display_name: ["பெயர்", "Name"],
  must_change_password: ["கடவுச்சொல் மாற்ற வேண்டும்", "Must change password"],
  title: ["தலைப்பு", "Title"],
  body: ["விவரம்", "Details"],
  value: ["மதிப்பு", "Value"],
  category: ["வகை", "Category"],
  work: ["வேலை விவரம்", "Work"],
  area: ["ஊர் / பகுதி", "Area"],
  pinned: ["பின்", "Pinned"],
  reports: ["தவறு புகார்", "Wrong-number reports"],
  added_by_name: ["சேர்த்தவர்", "Added by"],
  topic: ["வகை", "Topic"],
  status: ["நிலை", "Status"],
  hidden: ["மறைக்கப்பட்டது", "Hidden"],
  hidden_reason: ["மறைத்த காரணம்", "Hidden reason"],
  official: ["அதிகாரப்பூர்வ பதில்", "Official answer"],
  private: ["குழுவிற்கு மட்டும்", "Committee only"],
  author_name: ["எழுதியவர்", "Written by"],
};
const HIDDEN = new Set(["id", "created_at", "updated_at", "legacy_id", "collected_by", "user_id", "created_by", "added_by", "author", "author_kulam", "metoo", "reply_count", "last_activity", "edited_at", "question_id", "is_committee"]);
const RESTORABLE = new Set(["payments", "old_payments", "members", "donations", "contacts"]);
const PAGE = 150;

export default function HistoryPage() {
  const { t, lang, profile, toast } = useApp();
  const router = useRouter();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [kind, setKind] = useState<Kind>("all");
  const [act, setAct] = useState<Act>("changes");
  const [view, setView] = useState<"changes" | "logins">("changes");
  const [q, setQ] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [kulamNames, setKulamNames] = useState<Record<string, string>>({});
  const role = profile?.role;

  useEffect(() => {
    if (profile && role !== "super") router.replace("/");
  }, [profile, role, router]);

  const fetchPage = useCallback(
    async (from: number) => {
      let qb = supabase().from("audit_details").select("*");
      if (kind !== "all") qb = qb.eq("table_name", kind);
      if (act === "changes") qb = qb.in("action", ["UPDATE", "DELETE"]);
      else qb = qb.eq("action", act);
      const { data, error } = await qb.order("done_at", { ascending: false }).order("id", { ascending: false }).range(from, from + PAGE - 1);
      if (error) throw error;
      return (data || []) as AuditRow[];
    },
    [kind, act]
  );

  useEffect(() => {
    setRows(null);
    fetchPage(0)
      .then((d) => {
        setFailed(false);
        setRows(d);
        setMore(d.length === PAGE);
      })
      .catch(() => {
        setFailed(true);
        setRows([]);
      });
  }, [fetchPage]);

  useEffect(() => {
    loadMembers()
      .then((ms) => {
        const m: Record<string, string> = {};
        ms.forEach((x) => (m[x.id] = `${x.name} (${x.ref_number})`));
        setNames(m);
      })
      .catch(() => {});
    supabase()
      .from("kulams")
      .select("id,name")
      .then(({ data }) => {
        const m: Record<string, string> = {};
        (data || []).forEach((k) => (m[String(k.id)] = k.name));
        setKulamNames(m);
      });
  }, []);

  async function loadMore() {
    if (!rows) return;
    const d = await fetchPage(rows.length);
    setRows([...rows, ...d]);
    setMore(d.length === PAGE);
  }

  const show = (k: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "—";
    if (k === "member_id") return names[String(v)] || String(v).slice(0, 8);
    if (k === "kulam_id") return kulamNames[String(v)] || String(v);
    if (k === "kulam_ids" && Array.isArray(v)) return v.map((x) => kulamNames[String(x)] || x).join(", ") || "—";
    if (k === "paid_on") return fmtDate(String(v));
    if (k === "amount" || k === "old_tax" || k === "new_tax") return `₹${Number(v).toLocaleString("en-IN")}`;
    if (k === "photo_path") return L("புதிய படம்", "new photo");
    if (typeof v === "boolean") return v ? "✔" : "✘";
    if (typeof v === "object") return JSON.stringify(v);
    return String(v);
  };

  const title = (r: AuditRow) => {
    const d = (r.new_data || r.old_data || {}) as Record<string, unknown>;
    if (r.table_name === "payments" || r.table_name === "old_payments")
      return `#${d.receipt_no} · ${names[String(d.member_id)] || ""}`;
    if (r.table_name === "members") return `${d.name || ""} (${d.ref_number || ""})`;
    if (r.table_name === "profiles") return `${d.display_name || ""} · ${d.phone || ""}`;
    if (r.table_name === "donations") return `#${d.receipt_no} · ${d.name || ""}`;
    if (r.table_name === "questions") return `💬 ${d.title || ""} · ${d.author_name || ""}`;
    if (r.table_name === "replies") return `↩️ ${String(d.body || "").slice(0, 60)} · ${d.author_name || ""}`;
    if (r.table_name === "life_events") return `${d.kind === "death" ? "⚱️" : "👶"} ${d.person_name || ""} · ${d.event_date || ""}`;
    if (r.table_name === "contacts") return `📇 ${d.name || ""} · ${d.phone || ""}`;
    return String(d.title || d.name || d.key || r.row_id || "");
  };

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!rows) return [];
    if (!s) return rows;
    return rows.filter((r) => (title(r) + JSON.stringify(r.old_data) + JSON.stringify(r.new_data) + (r.done_by_name || "")).toLowerCase().includes(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, names]);

  async function restore(r: AuditRow) {
    if (!confirm(`${t("restore")}: ${title(r)}?`)) return;
    const { error } = await supabase().rpc("restore_deleted", { audit_id: r.id });
    if (error) return toast(error.message.includes("duplicate") ? t("receiptExists") : error.message, "error");
    toast(L("மீட்டெடுக்கப்பட்டது", "Restored"));
    fetchPage(0).then(setRows);
  }

  const kinds: Kind[] = ["all", "payments", "old_payments", "members", "profiles", "donations", "announcements", "contacts", "questions", "replies"];

  return (
    <>
      <PageHeader title={`📜 ${t("history")}`} subtitle={t("permanentNote")} />

      <div className="mb-4">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "changes", label: `📜 ${L("மாற்றங்கள்", "Changes")}` },
            { value: "logins", label: `🔐 ${L("உள்நுழைவு வரலாறு", "Login history")}` },
          ]}
        />
      </div>

      {view === "logins" ? (
        <LoginHistory />
      ) : (
      <>
      <div className="card mb-4 space-y-3 p-4">
        <Segmented
          value={act}
          onChange={setAct}
          options={[
            { value: "changes", label: `${t("edited")} + ${t("deleted")}` },
            { value: "UPDATE", label: `✏️ ${t("edited")}` },
            { value: "DELETE", label: `🗑️ ${t("deleted")}` },
            { value: "INSERT", label: `➕ ${t("added")}` },
          ]}
        />
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          {kinds.map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 sm:px-3.5 sm:py-1.5 sm:text-sm ${kind === k ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}
            >
              {k === "all" ? t("all") : `${TABLE[k][0]} ${L(TABLE[k][1], TABLE[k][2])}`}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-900/40" />
          <input className="input !pl-10 !py-2" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {!rows ? (
        <ListSkeleton />
      ) : list.length === 0 ? (
        <Empty text={failed ? t("loadFailed") : t("noResults")} />
      ) : (
        <div className="space-y-3">
          {list.map((r, i) => {
            const meta = TABLE[r.table_name] || ["•", r.table_name, r.table_name];
            const keys =
              r.action === "UPDATE" && r.old_data && r.new_data
                ? Object.keys(r.new_data).filter((k) => !HIDDEN.has(k) && JSON.stringify(r.new_data![k]) !== JSON.stringify(r.old_data![k]))
                : Object.keys((r.old_data || r.new_data || {}) as object).filter((k) => !HIDDEN.has(k) && FIELD[k]);
            if (r.action === "UPDATE" && keys.length === 0) return null;
            const tone =
              r.action === "DELETE"
                ? "border-red-400 bg-red-50/40"
                : r.action === "UPDATE"
                  ? "border-amber-400"
                  : "border-emerald-400";
            const data = (r.action === "DELETE" ? r.old_data : r.new_data) || {};
            const linkId = r.table_name === "members" ? r.row_id : (data as Record<string, unknown>).member_id;
            const memberLink = r.action !== "DELETE" && linkId ? String(linkId) : null;
            return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 10) * 0.02 }}
                className={`card border-l-4 p-4 ${tone}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg">{meta[0]}</span>
                  <span className="text-xs font-semibold text-amber-900/60">{L(meta[1], meta[2])}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      r.action === "DELETE" ? "bg-red-100 text-red-700" : r.action === "UPDATE" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {r.action === "DELETE" ? `🗑️ ${t("deleted")}` : r.action === "UPDATE" ? `✏️ ${t("edited")}` : `➕ ${t("added")}`}
                  </span>
                  <span className="ml-auto flex items-center gap-1 text-[11px] text-amber-900/50">
                    <Lock size={11} /> {new Date(r.done_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </div>
                <div className="mt-1.5 font-semibold text-maroon-900">{title(r)}</div>

                {r.action === "UPDATE" ? (
                  <div className="mt-2 overflow-hidden rounded-xl ring-1 ring-amber-100">
                    <table className="w-full table-fixed text-sm [overflow-wrap:anywhere]">
                      <thead className="bg-amber-50 text-[11px] text-amber-900/60">
                        <tr>
                          <th className="w-[28%] p-2 text-left font-semibold" />
                          <th className="p-2 text-left font-semibold">{t("before")}</th>
                          <th className="w-7 p-1" />
                          <th className="p-2 text-left font-semibold">{t("after")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {keys.map((k) => (
                          <tr key={k} className="border-t border-amber-100">
                            <td className="p-2 text-xs text-amber-900/70">{FIELD[k] ? L(FIELD[k][0], FIELD[k][1]) : k}</td>
                            <td className="p-2 text-red-700 line-through decoration-red-300">{show(k, r.old_data![k])}</td>
                            <td className="p-1 text-amber-900/40"><ArrowRight size={14} /></td>
                            <td className="p-2 font-semibold text-emerald-700">{show(k, r.new_data![k])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {keys.map((k) => (
                      <span key={k}>
                        <span className="text-xs text-amber-900/55">{L(FIELD[k][0], FIELD[k][1])}: </span>
                        <span className={r.action === "DELETE" ? "text-red-700" : "text-maroon-900"}>{show(k, (data as Record<string, unknown>)[k])}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-amber-900/55">
                  <span>
                    {t("by")}: <b>{r.done_by_name || (r.done_by ? r.done_by.slice(0, 8) : "system")}</b>
                  </span>
                  {memberLink && r.table_name !== "profiles" && (
                    <Link href={`/members/${memberLink}`} className="font-semibold text-saffron-600">
                      {t("member")} →
                    </Link>
                  )}
                  {role === "super" && r.action === "DELETE" && RESTORABLE.has(r.table_name) && (
                    <button onClick={() => restore(r)} className="ml-auto flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 font-bold text-white">
                      <RotateCcw size={13} /> {t("restore")}
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
          {more && (
            <div className="pt-2 text-center">
              <button onClick={loadMore} className="btn btn-ghost">+ {PAGE}</button>
            </div>
          )}
        </div>
      )}
      </>
      )}
    </>
  );
}
