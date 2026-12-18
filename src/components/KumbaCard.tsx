"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Pencil } from "lucide-react";
import { useApp } from "./Providers";
import { CountUp, Modal } from "./ui";
import { supabase } from "@/lib/supabase";
import { Secret, SecretNote, useFinanceAccess } from "./FinanceGate";

type Cfg = { enabled: boolean; date: string; time: string; target: number | null; donations: boolean; oldTax: boolean; showAmounts: boolean };
type Fund = { new_tax: number; new_paid: number; old_tax: number; old_paid: number; families: number; families_paid: number; families_partly?: number; families_unpaid?: number; donations: number; donors: number; today: number; pct?: number; hidden?: number };

const DEFAULT: Cfg = { enabled: true, date: "2027-03-18", time: "06:00", target: null, donations: true, oldTax: true, showAmounts: true };
const KEY = "kumbabishekam";

function left(to: number) {
  const ms = Math.max(0, to - Date.now());
  return { ms, d: Math.floor(ms / 86_400_000), h: Math.floor(ms / 3_600_000) % 24, m: Math.floor(ms / 60_000) % 60, s: Math.floor(ms / 1000) % 60 };
}

/** Home-page card: countdown to the kumbabishekam and how the fund is growing. */
export function KumbaCard({ className = "mb-6" }: { className?: string }) {
  const { lang, profile, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const reduce = useReducedMotion();
  const role = profile?.role;
  const isSuper = role === "super";
  const canSee = useFinanceAccess();
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [fund, setFund] = useState<Fund | null>(null);
  const [noFund, setNoFund] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState<Cfg | null>(null);

  useEffect(() => {
    const sb = supabase();
    sb.from("settings")
      .select("value")
      .eq("key", KEY)
      .maybeSingle()
      .then(({ data }) => {
        try {
          setCfg({ ...DEFAULT, ...(data?.value ? JSON.parse(data.value) : {}) });
        } catch {
          setCfg(DEFAULT);
        }
      });
    sb.rpc("kumba_fund").then(({ data, error }) => {
      if (error || !data) return setNoFund(true);
      const f = data as Record<string, number | string>;
      setFund(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v)])) as Fund);
    });
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!cfg || (!cfg.enabled && !isSuper)) return null;

  const at = new Date(`${cfg.date}T${cfg.time || "06:00"}:00+05:30`).getTime();
  const tl = left(at);
  void now; // re-render every second
  const sameDay = new Date(at).toDateString() === new Date().toDateString();
  const over = tl.ms === 0;

  const collected = fund ? fund.new_paid + (cfg.oldTax ? fund.old_paid : 0) + (cfg.donations ? fund.donations : 0) : 0;
  const target = fund ? cfg.target || fund.new_tax + (cfg.oldTax ? fund.old_tax : 0) : 0;
  // After supabase/finance-viewers.sql the database works out the % itself and sends
  // no amounts to people who may not see them.
  const pct = fund?.pct !== undefined ? fund.pct : target > 0 ? Math.round((100 * collected) / target) : 0;
  const showFund = !!fund && (target > 0 || (fund.pct !== undefined && fund.families > 0));
  const dateLabel = new Date(at).toLocaleDateString(lang === "ta" ? "ta-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  async function save() {
    if (!editing) return;
    const { error } = await supabase().from("settings").upsert({ key: KEY, value: JSON.stringify(editing) });
    if (error) return toast(error.message, "error");
    setCfg(editing);
    setEditing(null);
    toast(L("சேமிக்கப்பட்டது", "Saved"));
  }

  return (
    <>
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={`relative ${className} overflow-hidden rounded-3xl bg-gradient-to-br from-maroon-800 via-maroon-700 to-saffron-600 p-5 text-white shadow-xl md:p-7 ${!cfg.enabled ? "opacity-60" : ""}`}
      >
        {/* slow golden rays */}
        <motion.div
          className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full opacity-20"
          style={{ background: "repeating-conic-gradient(rgba(252,211,77,0.8) 0deg 5deg, transparent 5deg 15deg)" }}
          animate={reduce ? undefined : { rotate: 360 }}
          transition={{ repeat: Infinity, duration: 90, ease: "linear" }}
        />
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-widest text-gold-300">🛕 {L("மகா கும்பாபிஷேகம்", "Maha Kumbabishekam")}</div>
              <div className="mt-1 font-display text-lg font-extrabold leading-tight md:text-2xl">{dateLabel}</div>
              {!cfg.enabled && <div className="mt-1 text-xs font-bold text-gold-300">{L("(மறைக்கப்பட்டுள்ளது — நீங்கள் மட்டும் பார்க்கிறீர்கள்)", "(Hidden — only you can see it)")}</div>}
            </div>
            {isSuper && (
              <button onClick={() => setEditing(cfg)} className="shrink-0 rounded-full bg-white/15 p-2 ring-1 ring-white/30 hover:bg-white/25" aria-label={L("திருத்து", "Edit")}>
                <Pencil size={16} />
              </button>
            )}
          </div>

          {/* Countdown */}
          {over ? (
            <div className="mt-4 rounded-2xl bg-white/15 p-4 text-center font-display text-xl font-extrabold text-gold-300">
              {sameDay ? `🎉 ${L("இன்று கும்பாபிஷேகம்! அம்மன் அருள் பெறுவோம் 🙏", "Kumbabishekam is today! 🙏")}` : `🙏 ${L("கும்பாபிஷேகம் சிறப்பாக நடைபெற்றது — அனைவருக்கும் நன்றி", "The kumbabishekam was held — thank you all")}`}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              {[
                [tl.d, L("நாட்கள்", "days")],
                [tl.h, L("மணி", "hours")],
                [tl.m, L("நிமிடம்", "min")],
                [tl.s, L("வினாடி", "sec")],
              ].map(([v, label], i) => (
                <div key={i} className="rounded-2xl bg-white/15 px-1 py-2.5 ring-1 ring-white/20 backdrop-blur">
                  <div className="font-display text-2xl font-extrabold tabular-nums text-gold-300 md:text-4xl">{String(v).padStart(i === 0 ? 1 : 2, "0")}</div>
                  <div className="text-[11px] font-semibold text-white/80">{label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Fund */}
          {fund && showFund && (
            <div className="mt-5">
              <div className="flex items-end justify-between gap-2">
                <div className="text-sm font-semibold text-white/85">{L("திருப்பணி நிதி", "Temple fund")}</div>
                <div className="font-display text-2xl font-extrabold text-gold-300">{pct}%</div>
              </div>
              <div className="mt-1.5 h-4 overflow-hidden rounded-full bg-black/25 ring-1 ring-white/20">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-gold-400 via-gold-300 to-white"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, pct)}%` }}
                  transition={{ duration: reduce ? 0 : 1.4, ease: "easeOut" }}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div className="money text-lg font-extrabold">
                  <Secret allowed={canSee}>
                    <CountUp value={collected} />
                  </Secret>
                  <span className="ml-1 text-sm font-semibold text-white/70">
                    / <Secret allowed={canSee}>₹{target.toLocaleString("en-IN")}</Secret> {L("இலக்கு", "target")}
                  </span>
                </div>
                {canSee && fund.today > 0 && <div className="text-xs font-bold text-gold-300">+₹{fund.today.toLocaleString("en-IN")} {L("இன்று", "today")}</div>}
              </div>
              <Families fund={fund} L={L} />
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {fund.families_partly === undefined && <Stat label={L("வரி செலுத்திய குடும்பங்கள்", "Families paid")} value={`${fund.families_paid} / ${fund.families}`} />}
                <Stat label={L("புதிய வரி", "New tax")} value={<Secret allowed={canSee}>₹{fund.new_paid.toLocaleString("en-IN")}</Secret>} />
                {cfg.oldTax && <Stat label={L("பழைய வரி", "Old tax")} value={<Secret allowed={canSee}>₹{fund.old_paid.toLocaleString("en-IN")}</Secret>} />}
                {cfg.donations && <Stat label={`${L("நன்கொடை", "Donations")}${canSee ? ` · ${fund.donors}` : ""}`} value={<Secret allowed={canSee}>₹{fund.donations.toLocaleString("en-IN")}</Secret>} />}
              </div>
              <SecretNote allowed={canSee} />
            </div>
          )}
          {noFund && isSuper && (
            <div className="mt-4 rounded-xl bg-black/20 p-3 text-xs text-white/85">
              {L("நிதி முன்னேற்றம் காட்ட Supabase-இல் supabase/kumbabishekam.sql ஐ ஒருமுறை இயக்கவும்.", "To show fund progress, run supabase/kumbabishekam.sql once in Supabase.")}
            </div>
          )}
        </div>
      </motion.section>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={L("கும்பாபிஷேக அட்டை", "Kumbabishekam card")}>
        {editing && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">{L("தேதி", "Date")}</span>
                <input type="date" className="input" value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} />
              </label>
              <label className="block">
                <span className="label">{L("நேரம்", "Time")}</span>
                <input type="time" className="input" value={editing.time} onChange={(e) => setEditing({ ...editing, time: e.target.value })} />
              </label>
            </div>
            <label className="block">
              <span className="label">{L("நிதி இலக்கு (₹) — காலியாக விட்டால் மொத்த வரி", "Fund target (₹) — leave empty to use total tax")}</span>
              <input
                className="input"
                inputMode="numeric"
                value={editing.target ?? ""}
                placeholder={fund ? String(fund.new_tax + (editing.oldTax ? fund.old_tax : 0)) : ""}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/\D/g, ""));
                  setEditing({ ...editing, target: n > 0 ? n : null });
                }}
              />
            </label>
            <Toggle on={editing.oldTax} set={(v) => setEditing({ ...editing, oldTax: v })} label={L("பழைய வரி வசூலையும் சேர்", "Include old tax collected")} />
            <Toggle on={editing.donations} set={(v) => setEditing({ ...editing, donations: v })} label={L("நன்கொடைகளையும் சேர்", "Include donations")} />
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900/80">
              {L("தொகையை யார் பார்க்கலாம் என்பதை அமைப்புகள் பக்கத்தில் தேர்வு செய்யவும்; மற்றவர்களுக்கு மங்கலாகத் தெரியும்.", "Choose who can see the amounts on the Settings page; others see them blurred.")}
            </p>
            <Toggle on={editing.enabled} set={(v) => setEditing({ ...editing, enabled: v })} label={L("முகப்பில் அட்டையைக் காட்டு", "Show the card on the home page")} />
            <div className="flex gap-2 pt-1">
              <button className="btn btn-ghost flex-1" onClick={() => setEditing(null)}>
                {L("ரத்து", "Cancel")}
              </button>
              <button className="btn btn-primary flex-1" onClick={save}>
                {L("சேமி", "Save")}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/** Families: fully paid / partly paid / not paid, with a three-colour bar. */
function Families({ fund, L }: { fund: Fund; L: (ta: string, en: string) => string }) {
  if (fund.families_partly === undefined || fund.families_unpaid === undefined || !fund.families) return null;
  const parts: [number, string, string, string, string][] = [
    [fund.families_paid, "✅", L("முழுவதும் செலுத்தப்பட்டது", "Fully paid"), "bg-emerald-400", "text-emerald-200"],
    [fund.families_partly, "⏳", L("பகுதி செலுத்தப்பட்டது", "Partly paid"), "bg-gold-300", "text-gold-300"],
    [fund.families_unpaid, "⛔", L("செலுத்தப்படவில்லை", "Not paid"), "bg-red-400", "text-red-200"],
  ];
  return (
    <div className="mt-3 rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
      <div className="flex items-baseline justify-between text-xs text-white/75">
        <span>{L("குடும்பங்கள்", "Families")}</span>
        <span className="font-bold text-white">{fund.families}</span>
      </div>
      <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-black/25">
        {parts.map(([n, , , bar], i) => (
          <motion.div key={i} className={bar} initial={{ width: 0 }} animate={{ width: `${(100 * n) / fund.families}%` }} transition={{ duration: 1.2, ease: "easeOut", delay: 0.2 * i }} />
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        {parts.map(([n, icon, label, , tone], i) => (
          <div key={i} className="min-w-0">
            <div className={`font-display text-xl font-extrabold tabular-nums ${tone}`}>{n}</div>
            <div className="text-[11px] leading-tight text-white/80">
              {icon} {label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
      <div className="text-white/70">{label}</div>
      <div className="money text-sm font-bold">{value}</div>
    </div>
  );
}

function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => set(!on)} className="flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left text-sm font-semibold text-maroon-900 ring-1 ring-amber-200">
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-emerald-500" : "bg-amber-200"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}
