"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { LogIn, Search, Smartphone, Monitor, DoorOpen } from "lucide-react";
import { useApp } from "./Providers";
import { Empty, ListSkeleton } from "./ui";
import { supabase } from "@/lib/supabase";
import { ROLE_LABEL, type Role } from "@/lib/types";

type LoginRow = {
  id: number;
  user_id: string;
  phone: string | null;
  display_name: string | null;
  role: Role | null;
  device: string | null;
  logged_in_at: string;
  /** "login" = typed mobile + PIN; "open" = already signed in, opened the app. */
  kind?: string | null;
};

const isOpen = (r: LoginRow) => r.kind === "open" || / · app opened$/.test(r.device || "");

const PAGE = 200;

/** Who signed in and when. Super admin only (enforced by the database too). */
export function LoginHistory() {
  const { t, lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [rows, setRows] = useState<LoginRow[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [more, setMore] = useState(false);
  const [q, setQ] = useState("");

  async function fetchPage(from: number) {
    const { data, error } = await supabase()
      .from("login_log")
      .select("*")
      .order("logged_in_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    return (data || []) as LoginRow[];
  }

  useEffect(() => {
    fetchPage(0)
      .then((d) => {
        setRows(d);
        setMore(d.length === PAGE);
      })
      .catch(() => {
        setMissing(true);
        setRows([]);
      });
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!rows) return [];
    return s ? rows.filter((r) => `${r.display_name} ${r.phone} ${r.device}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  // Group by day, newest first
  const days = useMemo(() => {
    const g: { day: string; items: LoginRow[] }[] = [];
    list.forEach((r) => {
      const day = new Date(r.logged_in_at).toLocaleDateString(lang === "ta" ? "ta-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
      if (!g.length || g[g.length - 1].day !== day) g.push({ day, items: [] });
      g[g.length - 1].items.push(r);
    });
    return g;
  }, [list, lang]);

  const people = useMemo(() => new Set(list.map((r) => r.user_id)).size, [list]);

  if (!rows) return <ListSkeleton />;
  if (missing)
    return (
      <div className="card p-5 text-sm text-amber-900/80">
        🔐 {L("உள்நுழைவு வரலாறு இன்னும் இயக்கப்படவில்லை.", "Login history is not switched on yet.")}{" "}
        {L("Supabase SQL Editor-இல் supabase/login-log.sql ஐ ஒருமுறை இயக்கவும்.", "Run supabase/login-log.sql once in the Supabase SQL Editor.")}
      </div>
    );

  return (
    <>
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-900/40" />
          <input className="input !pl-10 !py-2" placeholder={L("பெயர் அல்லது கைபேசி எண்", "Name or mobile")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex gap-2 text-xs font-bold">
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-800 ring-1 ring-emerald-200">🔐 {list.filter((r) => !isOpen(r)).length} {L("உள்நுழைவுகள்", "logins")}</span>
          <span className="rounded-full bg-sky-50 px-3 py-1.5 text-sky-800 ring-1 ring-sky-200">📱 {list.filter(isOpen).length} {L("செயலி திறப்பு", "app opens")}</span>
          <span className="rounded-full bg-amber-50 px-3 py-1.5 text-amber-900 ring-1 ring-amber-200">👤 {people} {L("நபர்கள்", "people")}</span>
        </div>
      </div>

      {list.length === 0 ? (
        <Empty text={t("noResults")} />
      ) : (
        <div className="space-y-5">
          {days.map((d) => (
            <section key={d.day}>
              <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-900/60">
                <span className="h-px flex-1 bg-amber-200" /> {d.day} <span className="h-px flex-1 bg-amber-200" />
              </h3>
              <div className="space-y-2">
                {d.items.map((r, i) => {
                  const roleInfo = r.role ? ROLE_LABEL[r.role] : null;
                  const isPhone = /android|iphone/i.test(r.device || "");
                  const open = isOpen(r);
                  const device = (r.device || "").replace(/ · app opened$/, "");
                  return (
                    <motion.div
                      key={r.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 10) * 0.02 }}
                      className={`card flex items-center gap-3 border-l-4 p-3 ${open ? "border-sky-400" : "border-emerald-400"}`}
                    >
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${open ? "bg-sky-50 text-sky-700" : "bg-emerald-50 text-emerald-700"}`}>
                        {open ? <DoorOpen size={18} /> : <LogIn size={18} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="truncate font-bold text-maroon-900">{r.display_name || r.phone || "—"}</span>
                          {roleInfo && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${roleInfo.color}`}>{roleInfo[lang]}</span>}
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${open ? "bg-sky-100 text-sky-800" : "bg-emerald-100 text-emerald-800"}`}>
                            {open ? L("செயலி திறந்தார்", "Opened app") : L("உள்நுழைந்தார்", "Signed in")}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-amber-900/60">
                          {r.phone && <span>📞 {r.phone}</span>}
                          {device && (
                            <span className="flex items-center gap-1">
                              {isPhone ? <Smartphone size={12} /> : <Monitor size={12} />} {device}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-right text-sm font-bold text-maroon-800">
                        {new Date(r.logged_in_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </section>
          ))}
          {more && !q && (
            <div className="pt-2 text-center">
              <button
                className="btn btn-ghost"
                onClick={async () => {
                  const d = await fetchPage(rows.length);
                  setRows([...rows, ...d]);
                  setMore(d.length === PAGE);
                }}
              >
                + {PAGE}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
