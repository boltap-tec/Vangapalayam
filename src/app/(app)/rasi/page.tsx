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

/** Colour theme for a card by how good the day is. */
function theme(p: Palan) {
  if (p.house === 8)
    return { band: "from-red-600 to-rose-700", soft: "bg-red-50", ring: "ring-red-200", text: "text-red-700", bar: "bg-red-500", label: ["கவனம்", "Caution"] as const };
  if (p.stars >= 4)
    return { band: "from-emerald-500 to-teal-700", soft: "bg-emerald-50", ring: "ring-emerald-200", text: "text-emerald-700", bar: "bg-emerald-500", label: ["நல்ல நாள்", "Good day"] as const };
  if (p.stars === 3)
    return { band: "from-saffron-500 to-amber-600", soft: "bg-amber-50", ring: "ring-amber-200", text: "text-amber-700", bar: "bg-amber-500", label: ["சமநிலை", "Average"] as const };
  return { band: "from-orange-500 to-maroon-600", soft: "bg-orange-50", ring: "ring-orange-200", text: "text-orange-700", bar: "bg-orange-500", label: ["மிதமான நாள்", "Mixed day"] as const };
}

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

  const palans = useMemo(() => (d ? Array.from({ length: 12 }, (_, r) => rasiPalan(d, r)) : null), [d]);
  const others = Array.from({ length: 12 }, (_, i) => i).filter((r) => r !== mine);
  const best = palans ? palans.map((p, r) => ({ p, r })).filter((x) => x.p.stars >= 4) : [];
  const ashtamam = palans ? palans.findIndex((p) => p.house === 8) : -1;

  const [, m, day] = iso.split("-").map(Number);

  return (
    <div className="space-y-5">
      <PageHeader title={L("இன்றைய ராசி பலன்", "Daily Rasi Palan")} subtitle={L("12 ராசிகளுக்கும் — சந்திரன் நிலைப்படி", "For all 12 rasis — by the moon's position")} />

      {/* Hero: date, moon, best rasis and chandrashtamam */}
      <div className="temple-gradient relative overflow-hidden rounded-3xl p-4 text-white shadow-xl sm:p-6">
        <motion.div
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full opacity-20"
          style={{ background: "repeating-conic-gradient(rgba(252,211,77,0.7) 0deg 6deg, transparent 6deg 18deg)" }}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 90, ease: "linear" }}
        />
        <div className="relative flex items-center justify-between gap-2">
          <button onClick={() => setIso(isoAddDays(iso, -1))} className="rounded-full bg-white/15 p-2.5 backdrop-blur active:scale-95" aria-label="previous day">
            <ChevronLeft size={22} />
          </button>
          <div className="min-w-0 text-center">
            <div className="font-display text-2xl font-extrabold gold-text sm:text-3xl">
              {day} {engMonth(m, lang)}
            </div>
            <div className="text-sm font-semibold text-white/90">
              {d ? `${L(WEEKDAYS[d.weekday][0], WEEKDAYS[d.weekday][1])} · ${L(TAMIL_MONTHS[d.tamil.month][0], TAMIL_MONTHS[d.tamil.month][1])} ${d.tamil.day}` : " "}
            </div>
            {iso !== today && (
              <button onClick={() => setIso(today)} className="mt-1 rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold">
                {L("இன்றைக்குச் செல்", "Back to today")}
              </button>
            )}
          </div>
          <button onClick={() => setIso(isoAddDays(iso, 1))} className="rounded-full bg-white/15 p-2.5 backdrop-blur active:scale-95" aria-label="next day">
            <ChevronRight size={22} />
          </button>
        </div>

        {d && palans && (
          <div className="relative mt-4 grid gap-2 sm:grid-cols-3">
            <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
              <div className="text-[11px] font-semibold text-white/70">🌙 {L("சந்திரன் நிற்கும் ராசி", "Moon is in")}</div>
              <div className="mt-0.5 font-display text-lg font-extrabold">
                {RASI_ICON[d.moonSigns[0].value]} {L(RASI[d.moonSigns[0].value][0], RASI[d.moonSigns[0].value][1])}
              </div>
              {d.moonSigns.length > 1 && (
                <div className="text-xs text-white/80">
                  {L(
                    `${fmtEnd(d.moonSigns[0].end, iso, lang)} முதல் ${RASI[d.moonSigns[1].value][0]}`,
                    `${RASI[d.moonSigns[1].value][1]} from ${fmtEnd(d.moonSigns[0].end, iso, lang)}`
                  )}
                </div>
              )}
            </div>
            <div className="rounded-2xl bg-emerald-400/20 p-3 ring-1 ring-emerald-300/30 backdrop-blur">
              <div className="text-[11px] font-semibold text-emerald-100">⭐ {L("இன்று சிறப்பான ராசிகள்", "Best rasis today")}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {best.map(({ r }) => (
                  <span key={r} className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-emerald-800">
                    {RASI_ICON[r]} {L(RASI[r][0], RASI[r][1])}
                  </span>
                ))}
              </div>
            </div>
            {ashtamam >= 0 && (
              <div className="rounded-2xl bg-red-500/25 p-3 ring-1 ring-red-300/40 backdrop-blur">
                <div className="text-[11px] font-semibold text-red-100">⚠️ {L("சந்திராஷ்டமம்", "Chandrashtamam")}</div>
                <div className="mt-0.5 font-display text-lg font-extrabold">
                  {RASI_ICON[ashtamam]} {L(RASI[ashtamam][0], RASI[ashtamam][1])}
                </div>
                <div className="text-xs text-white/80">{L("புதிய முயற்சிகளைத் தவிர்க்கவும்", "Avoid starting new things")}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* My rasi picker */}
      <div className="card p-3">
        <div className="mb-2 text-xs font-bold text-maroon-800">👆 {L("உங்கள் ராசியைத் தேர்ந்தெடுங்கள் — அது முதலில் காட்டப்படும்", "Pick your rasi — it will be shown first")}</div>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
          {RASI.map((r, i) => {
            const on = mine === i;
            const p = palans?.[i];
            return (
              <button
                key={i}
                onClick={() => pickMine(i)}
                className={`relative flex flex-col items-center rounded-2xl px-1 py-2 transition active:scale-95 ${
                  on ? "bg-gradient-to-br from-saffron-500 to-maroon-600 text-white shadow-md" : "bg-amber-50/70 text-maroon-800 ring-1 ring-amber-100 hover:bg-amber-100"
                }`}
              >
                <span className="text-xl leading-none">{RASI_ICON[i]}</span>
                <span className="mt-1 text-[11px] font-bold leading-tight">{L(r[0], r[1])}</span>
                {p && (
                  <span className={`mt-1 h-1 w-8 overflow-hidden rounded-full ${on ? "bg-white/30" : "bg-amber-200/60"}`}>
                    <span className={`block h-full ${on ? "bg-white" : theme(p).bar}`} style={{ width: `${p.stars * 20}%` }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!palans ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : (
        <>
          {mine !== null && <RasiCard rasi={mine} p={palans[mine]} mine delay={0} iso={iso} big />}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {others.map((r, i) => (
              <RasiCard key={r} rasi={r} p={palans[r]} mine={false} delay={i + 1} iso={iso} />
            ))}
          </div>
        </>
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

function Stars({ n, light }: { n: number; light?: boolean }) {
  return (
    <span className="flex gap-0.5" aria-label={`${n}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={15} className={i <= n ? "fill-gold-300 text-gold-300" : light ? "text-white/35" : "text-amber-200"} />
      ))}
    </span>
  );
}

function Line({ icon, label, text, tone }: { icon: string; label: string; text: string; tone: string }) {
  return (
    <div className="flex gap-2.5">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <div className="text-[11px] font-bold uppercase tracking-wide text-amber-900/50">{label}</div>
        <div className="text-sm leading-snug text-amber-950/85">{text}</div>
      </div>
    </div>
  );
}

function RasiCard({ rasi, p, mine, delay, iso, big }: { rasi: number; p: Palan; mine: boolean; delay: number; iso: string; big?: boolean }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const T = (x: readonly [string, string]) => (lang === "ta" ? x[0] : x[1]);
  const t = theme(p);
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(delay, 12) * 0.035 }}
      className={`card flex flex-col overflow-hidden ${mine ? "ring-2 ring-saffron-500 ring-offset-2 ring-offset-amber-50" : ""}`}
    >
      {/* coloured band */}
      <div className={`relative overflow-hidden bg-gradient-to-br ${t.band} p-4 text-white`}>
        <span className="pointer-events-none absolute -bottom-6 -right-2 select-none text-8xl leading-none opacity-15">{RASI_ICON[rasi]}</span>
        <div className="relative flex items-center gap-3">
          <span className={`flex shrink-0 items-center justify-center rounded-2xl bg-white/20 text-white ring-1 ring-white/30 backdrop-blur ${big ? "h-16 w-16 text-4xl" : "h-12 w-12 text-2xl"}`}>
            {RASI_ICON[rasi]}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`font-display font-extrabold ${big ? "text-2xl" : "text-xl"}`}>{L(RASI[rasi][0], RASI[rasi][1])}</span>
              {mine && <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-maroon-700">{L("என் ராசி", "My rasi")}</span>}
            </div>
            <div className="line-clamp-1 text-[11px] text-white/75">{rasiStars(rasi, lang)}</div>
          </div>
        </div>
        <div className="relative mt-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold backdrop-blur">{T(t.label)}</span>
          <Stars n={p.stars} light />
        </div>
      </div>

      <div className={`flex flex-1 flex-col gap-3 p-4 ${big ? "sm:grid sm:grid-cols-2 sm:gap-4" : ""}`}>
        <div className={big ? "sm:col-span-2" : ""}>
          <div className={`font-display text-base font-extrabold ${t.text}`}>{T(p.title)}</div>
          <p className="mt-1 text-sm leading-relaxed text-amber-950/85">{T(p.general)}</p>
        </div>
        <Line icon="💼" label={L("தொழில் / பணம்", "Work / money")} text={T(p.work)} tone="bg-sky-50" />
        <Line icon="🏠" label={L("குடும்பம் / உடல்நலம்", "Family / health")} text={T(p.family)} tone="bg-pink-50" />
        <div className={`mt-auto rounded-2xl ${t.soft} px-3 py-2.5 text-sm ring-1 ${t.ring} ${big ? "sm:col-span-2" : ""}`}>
          <span className="font-bold text-maroon-800">🙏 {L("வழிபாடு", "Worship")}: </span>
          <span className="text-maroon-900/85">{T(p.remedy)}</span>
        </div>
        {p.other && (
          <div className={`rounded-xl border border-dashed border-amber-300 px-3 py-2 text-xs text-amber-900/75 ${big ? "sm:col-span-2" : ""}`}>
            🌙{" "}
            {p.other.before
              ? L(`${fmtEnd(p.other.at, iso, lang)} வரை: `, `Until ${fmtEnd(p.other.at, iso, lang)}: `)
              : L(`${fmtEnd(p.other.at, iso, lang)} முதல் சந்திரன் ராசி மாறுவதால்: `, `From ${fmtEnd(p.other.at, iso, lang)} the moon changes sign: `)}
            <b>{T(p.other.title)}</b> ({p.other.stars}/5)
          </div>
        )}
      </div>
    </motion.div>
  );
}
