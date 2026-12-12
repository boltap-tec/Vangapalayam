"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Info, Star } from "lucide-react";
import { useApp } from "@/components/Providers";
import { engMonth } from "@/components/Panchang";
import { PageHeader, Skeleton } from "@/components/ui";
import { RASI, TAMIL_MONTHS, WEEKDAYS, fmtEnd, getDay, isoAddDays, isoToday, type DayInfo } from "@/lib/panchang";
import { RASI_ICON, rasiPalan, rasiStars, type Palan } from "@/lib/rasipalan";

const MY_KEY = "my-rasi";

export default function RasiPage() {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const today = isoToday();
  const [iso, setIso] = useState(today);
  const [loaded, setLoaded] = useState<DayInfo | null>(null);
  const [mine, setMine] = useState<number | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      const v = localStorage.getItem(MY_KEY);
      setMine(v === null ? null : Number(v));
    }, 0);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => setLoaded(getDay(iso)), 20);
    return () => clearTimeout(id);
  }, [iso]);
  const d = loaded?.iso === iso ? loaded : null;

  function pickMine(r: number) {
    const v = mine === r ? null : r;
    setMine(v);
    if (v === null) localStorage.removeItem(MY_KEY);
    else localStorage.setItem(MY_KEY, String(v));
  }

  // my rasi first, then the usual order
  const order = useMemo(() => {
    const all = Array.from({ length: 12 }, (_, i) => i);
    return mine === null ? all : [mine, ...all.filter((r) => r !== mine)];
  }, [mine]);

  const [, m, day] = iso.split("-").map(Number);

  return (
    <div className="space-y-5">
      <PageHeader title={L("இன்றைய ராசி பலன்", "Daily Rasi Palan")} subtitle={L("12 ராசிகளுக்கும் — சந்திரன் நிலைப்படி", "For all 12 rasis — by the moon's position")} />

      <div className="card flex items-center justify-between gap-2 p-3">
        <button onClick={() => setIso(isoAddDays(iso, -1))} className="rounded-full bg-amber-100 p-2.5 text-maroon-700 active:scale-95" aria-label="previous day">
          <ChevronLeft size={22} />
        </button>
        <div className="text-center">
          <div className="font-display text-lg font-extrabold text-maroon-800">
            {day} {engMonth(m, lang)} · {d ? L(WEEKDAYS[d.weekday][0], WEEKDAYS[d.weekday][1]) : ""}
          </div>
          {d && (
            <div className="text-xs font-semibold text-saffron-700">
              {L(TAMIL_MONTHS[d.tamil.month][0], TAMIL_MONTHS[d.tamil.month][1])} {d.tamil.day} ·{" "}
              {L("சந்திரன்", "Moon in")} {L(RASI[d.moonSigns[0].value][0], RASI[d.moonSigns[0].value][1])}
              {d.moonSigns.length > 1 && (
                <>
                  {" "}
                  {L(
                    `→ ${fmtEnd(d.moonSigns[0].end, iso, lang)} முதல் ${RASI[d.moonSigns[1].value][0]}`,
                    `→ ${RASI[d.moonSigns[1].value][1]} from ${fmtEnd(d.moonSigns[0].end, iso, lang)}`
                  )}
                </>
              )}
            </div>
          )}
          {iso !== today && (
            <button onClick={() => setIso(today)} className="mt-1 text-xs font-bold text-saffron-600 underline">
              {L("இன்றைக்குச் செல்", "Back to today")}
            </button>
          )}
        </div>
        <button onClick={() => setIso(isoAddDays(iso, 1))} className="rounded-full bg-amber-100 p-2.5 text-maroon-700 active:scale-95" aria-label="next day">
          <ChevronRight size={22} />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <span className="self-center text-xs font-semibold text-amber-900/60">{L("என் ராசி:", "My rasi:")}</span>
        {RASI.map((r, i) => (
          <button
            key={i}
            onClick={() => pickMine(i)}
            className={`rounded-full px-2.5 py-1 text-xs font-bold ${mine === i ? "bg-maroon-600 text-white" : "bg-white text-maroon-800 ring-1 ring-amber-200"}`}
          >
            {RASI_ICON[i]} {L(r[0], r[1])}
          </button>
        ))}
      </div>

      {!d ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-56" />)}</div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {order.map((r, i) => (
            <RasiCard key={r} rasi={r} p={rasiPalan(d, r)} mine={mine === r} delay={i} iso={iso} />
          ))}
        </div>
      )}

      <p className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900/70">
        <Info size={16} className="mt-0.5 shrink-0" />
        {L(
          "இந்த பலன் சந்திர கோசாரப்படி (சந்திரன் உங்கள் ராசியிலிருந்து எத்தனையாவது வீட்டில் உள்ளது என்பதைக் கொண்டு) பொதுவாகக் கணிக்கப்படுகிறது. இது ராசிக்கான பொது வழிகாட்டி மட்டுமே — தனிப்பட்ட ஜாதகப் பலனுக்கு ஜோதிடரை அணுகவும்.",
          "These are general results by Chandra gochara (which house the moon is in, counted from your rasi). It is a general guide for the rasi only — for a personal horoscope, please consult an astrologer."
        )}
      </p>
    </div>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={14} className={i <= n ? "fill-gold-400 text-gold-500" : "text-amber-200"} />
      ))}
    </span>
  );
}

function RasiCard({ rasi, p, mine, delay, iso }: { rasi: number; p: Palan; mine: boolean; delay: number; iso: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const T = (x: [string, string]) => (lang === "ta" ? x[0] : x[1]);
  const bad = p.house === 8;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(delay, 12) * 0.03 }}
      className={`card overflow-hidden ${mine ? "ring-2 ring-saffron-500" : ""} ${bad ? "border-l-4 border-red-500" : ""}`}
    >
      <div className={`flex items-center gap-3 p-4 ${p.stars >= 4 ? "bg-gradient-to-r from-emerald-50 to-white" : bad ? "bg-gradient-to-r from-red-50 to-white" : "bg-gradient-to-r from-amber-50 to-white"}`}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-saffron-500 to-maroon-600 text-2xl text-white shadow">{RASI_ICON[rasi]}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-extrabold text-maroon-900">{L(RASI[rasi][0], RASI[rasi][1])}</span>
            {mine && <span className="rounded-full bg-saffron-500 px-2 py-0.5 text-[10px] font-bold text-white">{L("என் ராசி", "Mine")}</span>}
          </div>
          <div className="line-clamp-2 text-[11px] leading-snug text-amber-900/55">{rasiStars(rasi, lang)}</div>
        </div>
      </div>
      <div className="space-y-2 p-4 pt-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className={`font-bold ${bad ? "text-red-700" : "text-maroon-800"}`}>{T(p.title)}</span>
          <Stars n={p.stars} />
        </div>
        <p className="text-amber-950/85">{T(p.general)}</p>
        <p className="text-amber-950/75"><b>💼 </b>{T(p.work)}</p>
        <p className="text-amber-950/75"><b>🏠 </b>{T(p.family)}</p>
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-maroon-800">🙏 {T(p.remedy)}</p>
        {p.other && (
          <p className="text-xs text-amber-900/65">
            🌙{" "}
            {p.other.before
              ? L(`${fmtEnd(p.other.at, iso, lang)} வரை: `, `Until ${fmtEnd(p.other.at, iso, lang)}: `)
              : L(`${fmtEnd(p.other.at, iso, lang)} முதல் சந்திரன் ராசி மாறுவதால்: `, `From ${fmtEnd(p.other.at, iso, lang)} the moon changes sign: `)}
            <b>{T(p.other.title)}</b> ({p.other.stars}/5)
          </p>
        )}
      </div>
    </motion.div>
  );
}
