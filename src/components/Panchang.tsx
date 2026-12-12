"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, Flower2, Sparkles } from "lucide-react";
import { AnimIcon, NAV_STYLE, hoverParent } from "./AnimIcon";
import { useApp } from "./Providers";
import {
  FLAGS,
  NAKSHATRA,
  RASI,
  TAMIL_MONTHS,
  WEEKDAYS,
  fmtEnd,
  fmtTime,
  getDay,
  gowri,
  GOWRI,
  isoToday,
  nallaNeram,
  karanaName,
  yogaName,
  setSpecialDayEdits,
  type DayInfo,
  type FestivalKind,
  type FlagKey,
  type SpecialDayEdits,
} from "@/lib/panchang";
import { supabase } from "@/lib/supabase";

// ---- super admin's muhurtham / karinaal corrections (settings key "special_days") ----
let editsLoad: Promise<void> | null = null;
let editsVersion = 0;
const editsListeners = new Set<(v: number) => void>();
function loadEdits() {
  editsLoad ??= Promise.resolve(supabase().from("settings").select("value").eq("key", "special_days").maybeSingle()).then(({ data }) => {
    try {
      if (data?.value) setSpecialDayEdits(JSON.parse(data.value) as SpecialDayEdits);
    } catch {}
    editsVersion++;
    editsListeners.forEach((l) => l(editsVersion));
  });
  return editsLoad;
}
/** Save corrections and refresh every calendar on screen. */
export async function saveSpecialDayEdits(e: SpecialDayEdits) {
  const { error } = await supabase().from("settings").upsert({ key: "special_days", value: JSON.stringify(e) });
  if (error) return error.message;
  setSpecialDayEdits(e);
  editsVersion++;
  editsListeners.forEach((l) => l(editsVersion));
  return null;
}
/** Changes when the corrections load or change, so screens recompute. */
export function useSpecialDaysVersion() {
  const [v, setV] = useState(editsVersion);
  useEffect(() => {
    editsListeners.add(setV);
    loadEdits();
    return () => {
      editsListeners.delete(setV);
    };
  }, []);
  return v;
}

const ENG_MONTHS_TA = ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"];
const ENG_MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const engMonth = (m: number, lang: "ta" | "en") => (lang === "ta" ? ENG_MONTHS_TA : ENG_MONTHS_EN)[m - 1];

/** "காலை 9:00 – 10:30": the part of day is not repeated when it is the same. */
export function timeRange(a: [Date, Date], lang: "ta" | "en") {
  const x = fmtTime(a[0], lang);
  const y = fmtTime(a[1], lang);
  const px = x.split(" ")[lang === "ta" ? 0 : 1];
  const py = y.split(" ")[lang === "ta" ? 0 : 1];
  if (px !== py) return `${x} – ${y}`;
  return lang === "ta" ? `${x} – ${y.split(" ")[1]}` : `${x.split(" ")[0]} – ${y}`;
}

/** Drawn moon for Pournami (glowing full moon) and Amavasai (dark new moon with a silver rim). */
export function MoonIcon({ phase, size = 16 }: { phase: "full" | "new"; size?: number }) {
  const id = `moon-${phase}`;
  return phase === "full" ? (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0" style={{ filter: "drop-shadow(0 0 3px rgba(251,191,36,.75))" }}>
      <defs>
        <radialGradient id={id} cx="38%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="55%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill={`url(#${id})`} />
      <circle cx="11" cy="12" r="2.6" fill="#F59E0B" opacity=".25" />
      <circle cx="20" cy="19" r="3.4" fill="#F59E0B" opacity=".22" />
      <circle cx="18" cy="9.5" r="1.5" fill="#F59E0B" opacity=".25" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <defs>
        <radialGradient id={id} cx="35%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#0F172A" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill={`url(#${id})`} />
      <path d="M8 7.5 A12 12 0 0 0 8 24.5" fill="none" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" opacity=".85" />
      <circle cx="16" cy="16" r="14" fill="none" stroke="#CBD5E1" strokeWidth="1" opacity=".6" />
    </svg>
  );
}

/** A festival's picture. Flag emoji don't draw on Windows (they show as "IN"), so the Indian flag is drawn. */
export function FestIcon({ icon, size = 14 }: { icon: string; size?: number }) {
  if (icon === "🇮🇳")
    return (
      <svg width={size * 1.25} height={size} viewBox="0 0 30 20" aria-hidden className="shrink-0 rounded-[2px] shadow-sm">
        <rect width="30" height="20" fill="#fff" />
        <rect width="30" height="6.67" fill="#FF9933" />
        <rect y="13.33" width="30" height="6.67" fill="#138808" />
        <circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" strokeWidth=".8" />
        <circle cx="15" cy="10" r=".6" fill="#000080" />
      </svg>
    );
  return <span style={{ fontSize: size, lineHeight: 1 }}>{icon}</span>;
}

/** A day marker's picture: drawn moons for Amavasai / Pournami, the emoji for the rest. */
export function FlagIcon({ k, size = 14 }: { k: FlagKey; size?: number }) {
  if (k === "pournami") return <MoonIcon phase="full" size={size} />;
  if (k === "amavasai") return <MoonIcon phase="new" size={size} />;
  return <span style={{ fontSize: size * 0.9, lineHeight: 1 }}>{FLAGS[k].icon}</span>;
}

/** Colours for each kind of festival: chip gradient, light cell background, name colour. */
export const FEST_STYLE: Record<FestivalKind, { chip: string; cell: string; text: string }> = {
  tamil: { chip: "bg-gradient-to-r from-saffron-500 to-maroon-600 text-white", cell: "bg-gradient-to-b from-orange-50 to-amber-100 ring-1 ring-saffron-300", text: "text-maroon-700" },
  hindu: { chip: "bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white", cell: "bg-gradient-to-b from-rose-50 to-pink-100 ring-1 ring-rose-300", text: "text-rose-700" },
  national: { chip: "bg-gradient-to-r from-orange-400 via-white to-green-500 text-slate-900 ring-1 ring-slate-200", cell: "bg-gradient-to-b from-orange-50 via-white to-green-50 ring-1 ring-green-300", text: "text-green-800" },
  other: { chip: "bg-gradient-to-r from-sky-500 to-indigo-600 text-white", cell: "bg-gradient-to-b from-sky-50 to-indigo-100 ring-1 ring-sky-300", text: "text-indigo-700" },
};

/** The day's markers and festivals as small chips. */
export function DayChips({ d, size = "md" }: { d: DayInfo; size?: "sm" | "md" }) {
  const { lang } = useApp();
  const cls = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";
  return (
    <div className="flex flex-wrap gap-1.5">
      {d.festivals.map((f) => (
        <span key={f.en} className={`inline-flex items-center gap-1 rounded-full font-bold shadow-sm ${FEST_STYLE[f.kind].chip} ${cls}`}>
          <FestIcon icon={f.icon} size={size === "sm" ? 12 : 14} /> {lang === "ta" ? f.ta : f.en}
          {f.holiday && <span className="rounded-full bg-white/85 px-1.5 text-[9px] font-extrabold text-red-600">{lang === "ta" ? "விடுமுறை" : "Holiday"}</span>}
        </span>
      ))}
      {d.flags.map((k) => (
        <span key={k} className={`inline-flex items-center gap-1 rounded-full font-semibold ${FLAGS[k].tone} ${cls}`}>
          <FlagIcon k={k} size={size === "sm" ? 13 : 15} /> {lang === "ta" ? FLAGS[k].ta : FLAGS[k].en}
        </span>
      ))}
    </div>
  );
}

/** Full daily sheet, like a Tamil daily calendar page. */
export function DaySheet({ d }: { d: DayInfo }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [, m, day] = d.iso.split("-").map(Number);
  const tm = TAMIL_MONTHS[d.tamil.month];
  const list = (items: { name: string; end: Date }[]) =>
    items.map((x, i) => (
      <div key={i} className={i ? "mt-1 text-amber-900/60" : "text-maroon-900"}>
        <span className="font-semibold">{x.name}</span>
        {i < items.length - 1 && (
          <span className="block text-xs font-normal text-amber-900/55">{L(`${fmtEnd(x.end, d.iso, lang)} வரை`, `till ${fmtEnd(x.end, d.iso, lang)}`)}</span>
        )}
      </div>
    ));
  const good = nallaNeram(d);

  return (
    <motion.div key={d.iso} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card overflow-hidden">
      <div className="temple-gradient relative overflow-hidden p-4 text-white sm:p-5">
        <motion.div
          className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full opacity-20"
          style={{ background: "repeating-conic-gradient(rgba(252,211,77,0.7) 0deg 6deg, transparent 6deg 18deg)" }}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 80, ease: "linear" }}
        />
        <div className="relative flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-white text-maroon-800 shadow-lg">
            <div className="font-display text-4xl font-extrabold leading-none">{day}</div>
            <div className="mt-0.5 text-[11px] font-semibold text-amber-900/70">{engMonth(m, lang)}</div>
          </div>
          <div className="min-w-0">
            <div className="font-display text-2xl font-extrabold gold-text">
              {L(tm[0], tm[1])} {d.tamil.day}
            </div>
            <div className="text-sm font-semibold">{L(WEEKDAYS[d.weekday][0], WEEKDAYS[d.weekday][1])}</div>
            <div className="text-xs text-white/75">{L(`${d.tamil.year} ஆண்டு`, `${d.tamil.yearEn} year`)}</div>
          </div>
        </div>
        {d.festivals.length > 0 && (
          <div className="relative mt-3 flex flex-wrap gap-2">
            {d.festivals.map((f, i) => (
              <motion.div
                key={f.en}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1, y: [0, -4, 0] }}
                transition={{ delay: 0.1 * i, y: { repeat: Infinity, duration: 2.4, ease: "easeInOut", delay: 0.4 } }}
                className="flex items-center gap-2 rounded-2xl bg-white/15 py-1.5 pl-1.5 pr-3 ring-1 ring-white/25 backdrop-blur"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow"><FestIcon icon={f.icon} size={24} /></span>
                <span className="font-display text-base font-extrabold leading-tight">
                  {lang === "ta" ? f.ta : f.en}
                  {f.holiday && <span className="block text-[11px] font-bold text-gold-300">{L("அரசு விடுமுறை", "Government holiday")}</span>}
                </span>
              </motion.div>
            ))}
          </div>
        )}
        {d.flags.length > 0 && (
          <div className="relative mt-3">
            <DayChips d={{ ...d, festivals: [] }} />
          </div>
        )}
      </div>

      <div className="space-y-3 p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2">
          <Tile icon="🌅" label={L("சூரிய உதயம்", "Sunrise")} value={fmtTime(d.sunrise, lang)} tone="bg-amber-50 ring-amber-200 text-amber-900" />
          <Tile icon="🌇" label={L("சூரிய அஸ்தமனம்", "Sunset")} value={fmtTime(d.sunset, lang)} tone="bg-orange-50 ring-orange-200 text-orange-900" />
        </div>

        <div className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
          <div className="mb-2 text-xs font-bold text-emerald-800">✨ {L("நல்ல நேரம்", "Nalla neram")}</div>
          <div className="flex flex-wrap gap-1.5">
            {good.length ? (
              good.map((r, i) => (
                <span key={i} className="whitespace-nowrap rounded-full bg-white px-3 py-1 text-sm font-bold text-emerald-700 shadow-sm">
                  {timeRange(r, lang)}
                </span>
              ))
            ) : (
              <span className="text-sm text-emerald-800/70">—</span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Tile icon="🚫" label={L("ராகு காலம்", "Rahu kalam")} value={timeRange(d.rahu, lang)} tone="bg-red-50 ring-red-200 text-red-800" small />
          <Tile icon="🚫" label={L("எமகண்டம்", "Yamagandam")} value={timeRange(d.yama, lang)} tone="bg-red-50 ring-red-200 text-red-800" small />
          <Tile icon="⏳" label={L("குளிகை", "Kuligai")} value={timeRange(d.kuligai, lang)} tone="bg-stone-100 ring-stone-200 text-stone-800" small />
        </div>

        <dl className="divide-y divide-amber-100 overflow-hidden rounded-2xl bg-white ring-1 ring-amber-100">
          <PRow label={L("🌙 திதி", "🌙 Tithi")}>
            {list(d.tithi.map((x) => ({ name: `${L(x.value.waxing ? "வளர்பிறை" : "தேய்பிறை", x.value.waxing ? "Waxing" : "Waning")} ${L(x.value.ta, x.value.en)}`, end: x.end })))}
          </PRow>
          <PRow label={L("⭐ நட்சத்திரம்", "⭐ Star")}>{list(d.nakshatra.map((x) => ({ name: L(NAKSHATRA[x.value][0], NAKSHATRA[x.value][1]), end: x.end })))}</PRow>
          <PRow label={L("🔗 யோகம்", "🔗 Yogam")}>{list(d.yoga.map((x) => ({ name: L(yogaName(x.value)[0], yogaName(x.value)[1]), end: x.end })))}</PRow>
          <PRow label={L("➗ கரணம்", "➗ Karanam")}>{list(d.karana.slice(0, 2).map((x) => ({ name: L(karanaName(x.value)[0], karanaName(x.value)[1]), end: x.end })))}</PRow>
          <PRow label={L("🌙 சந்திரன் ராசி", "🌙 Moon sign")}>{list(d.moonSigns.map((x) => ({ name: L(RASI[x.value][0], RASI[x.value][1]), end: x.end })))}</PRow>
          <PRow label={L("🌘 சந்திராஷ்டமம்", "🌘 Chandrashtamam")}>
            {list(d.moonSigns.map((x) => ({ name: `${L(RASI[(x.value + 5) % 12][0], RASI[(x.value + 5) % 12][1])} ${L("ராசி", "rasi")}`, end: x.end })))}
          </PRow>
          <PRow label={L("🧭 சூலம்", "🧭 Soolam")}>
            <span className="font-semibold text-maroon-900">{L(d.soolam.ta, d.soolam.en)}</span>
            <span className="block text-xs text-amber-900/60">{L("பரிகாரம்", "Remedy")}: {L(d.soolam.remedyTa, d.soolam.remedyEn)}</span>
          </PRow>
        </dl>
      </div>
      <GowriTable iso={d.iso} />
    </motion.div>
  );
}

/** Gowri panchangam: 8 day and 8 night periods, good ones in green. */
function GowriTable({ iso }: { iso: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const g = gowri(iso);
  const now = useNow();
  const col = (title: string, slots: ReturnType<typeof gowri>["day"]) => (
    <div>
      <div className="mb-1.5 text-xs font-bold text-amber-900/60">{title}</div>
      <ul className="space-y-1">
        {slots.map((x, i) => {
          const live = now >= x.start.getTime() && now < x.end.getTime();
          return (
            <li
              key={i}
              className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 text-[11px] sm:px-2 sm:text-xs ${
                x.good ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"
              } ${live ? "ring-2 ring-saffron-500" : ""}`}
            >
              <span className="whitespace-nowrap font-bold">{L(GOWRI[x.name][0], GOWRI[x.name][1])}</span>
              <span className="whitespace-nowrap tabular-nums">{fmtTime(x.start, lang)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
  return (
    <div className="border-t border-amber-100 p-4">
      <div className="mb-2 font-display text-base font-bold text-maroon-800">🪷 {L("கௌரி பஞ்சாங்கம்", "Gowri panchangam")}</div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {col(L("☀️ பகல் (தொடக்க நேரம்)", "☀️ Day (start time)"), g.day)}
        {col(L("🌙 இரவு (தொடக்க நேரம்)", "🌙 Night (start time)"), g.night)}
      </div>
      <div className="mt-2 text-[11px] text-amber-900/55">
        {L(
          "பச்சை = நல்லது (அமிர்தம், உத்தி, லாபம், தனம், சுகம்) · சிவப்பு = தவிர்க்கவும் (ரோகம், சோரம், விஷம்). நல்ல நேரம் = கௌரி நல்ல நேரத்தில் ராகு, எமகண்டம், குளிகை நீக்கியது.",
          "Green = good (Amirdha, Uthi, Laabam, Dhanam, Sugam) · Red = avoid (Rogam, Soram, Visham). Nalla neram = good Gowri times with Rahu, Yamagandam and Kuligai removed."
        )}
      </div>
    </div>
  );
}

/** A small coloured box: label on top, time below. */
function Tile({ icon, label, value, tone, small }: { icon: string; label: string; value: string; tone: string; small?: boolean }) {
  return (
    <div className={`rounded-2xl p-2.5 ring-1 ${tone}`}>
      <div className="text-[11px] font-semibold opacity-80">
        {icon} {label}
      </div>
      <div className={`mt-0.5 font-bold leading-snug ${small ? "text-[13px]" : "text-base"}`}>{value}</div>
    </div>
  );
}

/** Panchangam row: fixed label column, value stacked on the left so it never squeezes. */
function PRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 px-3 py-2.5 text-sm">
      <dt className="w-24 shrink-0 text-amber-900/70 sm:w-28">{label}</dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

/** Current time, refreshed every minute (0 until mounted). */
function useNow() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return now;
}

/** The nalla neram period now running or next today. */
function nextGood(d: DayInfo, now: number): [Date, Date] | null {
  return nallaNeram(d).find(([, b]) => b.getTime() > now) ?? null;
}

/** Small home-page card: today's Tamil date, tithi, star and Rahu kalam. */
export function TodayPanchang({ className = "mb-6" }: { className?: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [d, setD] = useState<DayInfo | null>(null);
  const now = useNow();
  const version = useSpecialDaysVersion();
  useEffect(() => {
    // worked out after the page shows, so it never slows the first paint
    const id = setTimeout(() => setD(getDay(isoToday())), 50);
    return () => clearTimeout(id);
  }, [version]);
  if (!d) return null;
  const tm = TAMIL_MONTHS[d.tamil.month];
  const t = d.tithi[0].value;
  const good = nextGood(d, now);
  return (
    <div className={className}>
    <Link href="/calendar" className="block">
      <motion.div
        {...hoverParent}
        initial={{ opacity: 0, y: 10 }}
        variants={{ rest: { opacity: 1, y: 0 }, hover: { opacity: 1, y: -2 } }}
        className="flex items-center gap-3 rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-orange-50 p-3.5 shadow-sm sm:p-4"
      >
        <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-saffron-500 to-maroon-600 text-white shadow">
          <AnimIcon href="/calendar"><CalendarDays size={18} /></AnimIcon>
          <div className="font-display text-lg font-extrabold leading-none">{d.tamil.day}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-base font-bold text-maroon-800">
            {L(tm[0], tm[1])} {d.tamil.day} · {L(WEEKDAYS[d.weekday][0], WEEKDAYS[d.weekday][1])}
          </div>
          <div className="text-xs text-amber-900/70">
            {L(t.ta, t.en)} · {L(NAKSHATRA[d.nakshatra[0].value][0], NAKSHATRA[d.nakshatra[0].value][1])}
          </div>
          <div className="text-xs">
            {good && <span className="mr-2 font-semibold text-emerald-700">✨ {timeRange(good, lang)}</span>}
            <span className="font-semibold text-red-700">
              {L("ராகு", "Rahu")} {timeRange(d.rahu, lang)}
            </span>
          </div>
          {(d.festivals.length > 0 || d.flags.length > 0) && (
            <div className="mt-1.5">
              <DayChips d={d} size="sm" />
            </div>
          )}
        </div>
        <AnimIcon anim="swipe"><ArrowRight size={18} className="shrink-0 text-saffron-600" /></AnimIcon>
      </motion.div>
    </Link>
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      <Link href="/rasi" className="block rounded-2xl bg-gradient-to-r from-saffron-500 to-maroon-600 text-sm font-bold text-white shadow-sm">
        <motion.span {...hoverParent} className="flex items-center justify-between gap-2 px-3 py-2">
          <span className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white shadow-sm" style={{ color: NAV_STYLE["/rasi"].d }}>
              <AnimIcon href="/rasi"><Sparkles size={18} /></AnimIcon>
            </span>
            {L("இன்றைய ராசி பலன்", "Today's rasi palan")}
          </span>
          <AnimIcon anim="swipe"><ArrowRight size={16} /></AnimIcon>
        </motion.span>
      </Link>
      <Link href="/life" className="block rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-700 text-sm font-bold text-white shadow-sm">
        <motion.span {...hoverParent} className="flex items-center justify-between gap-2 px-3 py-2">
          <span className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white shadow-sm" style={{ color: NAV_STYLE["/life"].d }}>
              <AnimIcon href="/life"><Flower2 size={18} /></AnimIcon>
            </span>
            {L("இறப்பு / பிறப்பு கணிப்பு", "Death / birth calculator")}
          </span>
          <AnimIcon anim="swipe"><ArrowRight size={16} /></AnimIcon>
        </motion.span>
      </Link>
    </div>
    </div>
  );
}
