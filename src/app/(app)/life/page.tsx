"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Info } from "lucide-react";
import { useApp } from "@/components/Providers";
import { PageHeader, Segmented, Skeleton } from "@/components/ui";
import {
  NAKSHATRA,
  RASI,
  TAMIL_MONTHS,
  WEEKDAYS,
  birthDasa,
  birthInfo,
  deathCalc,
  fmtEnd,
  getDay,
  isoAddDays,
  isoToday,
  nakshatraLord,
  nextStarBirthday,
  planetName,
  rasiLord,
} from "@/lib/panchang";

/** Nothing on this page is saved: it only works out the details for the date and time typed in. */
export default function LifeCalculatorPage() {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [tab, setTab] = useState<"death" | "birth">("death");
  const [date, setDate] = useState(isoToday());
  const [time, setTime] = useState("");
  // Show the page first, then work out the results (the thithi search takes a moment on phones).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 30);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title={L("இறப்பு / பிறப்பு கணிப்பு", "Death / Birth Calculator")}
        subtitle={L("தேதியும் நேரமும் கொடுத்தால் போதும் — எதுவும் சேமிக்கப்படாது", "Just enter the date and time — nothing is saved")}
      />

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "death", label: L("⚱️ இறப்பு — அடைப்பு, திதி", "⚱️ Death — adaippu, thithi") },
          { value: "birth", label: L("👶 பிறப்பு — ராசி, நட்சத்திரம்", "👶 Birth — rasi, star") },
        ]}
      />

      <div className="card grid grid-cols-2 gap-3 p-4">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-maroon-800">{tab === "death" ? L("இறந்த தேதி", "Date of death") : L("பிறந்த தேதி", "Date of birth")}</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-maroon-800">{tab === "death" ? L("இறந்த நேரம்", "Time of death") : L("பிறந்த நேரம்", "Time of birth")}</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="input" />
        </label>
        {!time && (
          <p className="col-span-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900/80">
            ⏰ {L("நேரம் கொடுத்தால் நட்சத்திரம் சரியாக வரும். இல்லையெனில் மதியம் 12 மணி கொண்டு கணக்கிடப்படும்.", "Give the time for the correct star. Without it, 12 noon is used.")}
          </p>
        )}
      </div>

      {!ready ? <Skeleton className="h-72" /> : tab === "death" ? <DeathResult date={date} time={time} /> : <BirthResult date={date} time={time} />}
    </div>
  );
}

function fmtD(iso: string, lang: "ta" | "en") {
  const [y, m, d] = iso.split("-").map(Number);
  const wd = WEEKDAYS[new Date(iso + "T00:00:00Z").getUTCDay()][lang === "ta" ? 0 : 1];
  return `${d}/${m}/${y} (${wd})`;
}

function Row({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 bg-white px-4 py-2.5">
      <dt className="shrink-0 text-sm text-amber-900/70">{k}</dt>
      <dd className={`text-right text-sm font-semibold ${strong ? "text-maroon-900" : "text-maroon-800"}`}>{v}</dd>
    </div>
  );
}

/** When no time is given: does the star change during that day? */
function StarChangeNote({ date, time }: { date: string; time: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const changes = useMemo(
    () =>
      time
        ? []
        : [getDay(isoAddDays(date, -1)), getDay(date)]
            .flatMap((d) => d.nakshatra.slice(0, -1).map((x) => ({ end: x.end, from: x.value })))
            .filter((c) => new Date(c.end.getTime() + 330 * 60_000).toISOString().slice(0, 10) === date),
    [date, time]
  );
  if (!changes.length) return null;
  return (
    <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">
      ⚠️{" "}
      {changes.map((c, i) => (
        <span key={i}>
          {L(
            `இந்த நாளில் ${fmtEnd(c.end, date, lang)} மணிக்கு ${NAKSHATRA[c.from][0]} முடிந்து ${NAKSHATRA[(c.from + 1) % 27][0]} தொடங்குகிறது. `,
            `On this day ${NAKSHATRA[c.from][1]} ends and ${NAKSHATRA[(c.from + 1) % 27][1]} begins at ${fmtEnd(c.end, date, lang)}. `
          )}
        </span>
      ))}
      {L("சரியான பலனுக்கு நேரத்தைக் கொடுக்கவும்.", "Please enter the time for the right result.")}
    </p>
  );
}

function DeathResult({ date, time }: { date: string; time: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const c = useMemo(() => deathCalc(date, time || null), [date, time]);
  const tm = TAMIL_MONTHS[c.tamilMonth];
  const has = c.adaippu.months > 0;
  return (
    <motion.div key={date + time} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <StarChangeNote date={date} time={time} />

      <div className={`rounded-3xl p-5 text-center text-white shadow-lg ${has ? "bg-gradient-to-br from-red-600 to-maroon-700" : "bg-gradient-to-br from-emerald-500 to-emerald-700"}`}>
        <div className="text-sm opacity-85">
          {L("இறந்த நட்சத்திரம்", "Star at death")}: <b>{L(NAKSHATRA[c.nakshatra][0], NAKSHATRA[c.nakshatra][1])} · {c.pada} {L("பாதம்", "pada")}</b>
        </div>
        <div className="mt-2 font-display text-3xl font-extrabold">
          {has ? L(`அடைப்பு உண்டு — ${c.adaippu.months} மாதம்`, `Adaippu — ${c.adaippu.months} months`) : L("அடைப்பு இல்லை", "No adaippu")}
        </div>
        {has && c.adaippu.until && <div className="mt-1 text-sm opacity-90">{L(`${fmtD(c.adaippu.until, lang)} வரை`, `Until ${fmtD(c.adaippu.until, lang)}`)}</div>}
      </div>

      <dl className="card grid gap-px overflow-hidden bg-amber-100">
        <Row k={L("தமிழ் தேதி", "Tamil date")} v={`${L(c.tamil.year, c.tamil.yearEn)} · ${L(tm[0], tm[1])} ${c.tamil.day} · ${L(WEEKDAYS[c.weekday][0], WEEKDAYS[c.weekday][1])}`} />
        <Row k={L("திதி (திவசத்துக்கு)", "Thithi (for the yearly rite)")} v={`${L(tm[0], tm[1])} · ${L(c.tithi.waxing ? "வளர்பிறை" : "தேய்பிறை", c.tithi.waxing ? "waxing" : "waning")} ${L(c.tithi.ta, c.tithi.en)}`} strong />
        {c.rites.map((r) => (
          <Row key={r.iso} k={L(r.ta, r.en)} v={fmtD(r.iso, lang)} />
        ))}
        {c.thithis.map((t, i) => (
          <Row key={t} k={L(`${i + 1}ஆம் ஆண்டு திவசம்`, `Year ${i + 1} thithi`)} v={fmtD(t, lang)} strong />
        ))}
      </dl>

      {has && (
        <div className="card space-y-1 p-4 text-sm text-amber-950/80">
          <div className="font-bold text-maroon-800">🪔 {L("வழக்கமான பரிகாரம்", "Usual remedy")}</div>
          <p>
            {L(
              "இறந்த இடத்தில் அடைப்பு காலம் முடியும் வரை தினமும் மாலை விளக்கு ஏற்றி, தண்ணீர் வைத்து, கற்பூர ஆரத்தி காட்டுவது வழக்கம். காலம் முடிந்ததும் உரிய சாந்தி செய்யப்படும். வீட்டைப் பூட்ட வேண்டியதில்லை என்றும் பல பெரியவர்கள் சொல்கின்றனர்.",
              "Customarily a lamp is lit every evening at the place of death, with water and camphor aarti, until the adaippu period ends; then the proper shanti is done. Many elders say the house need not be locked."
            )}
          </p>
        </div>
      )}

      <p className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900/70">
        <Info size={16} className="mt-0.5 shrink-0" />
        {L(
          "அடைப்பு: அவிட்டம், சதயம், பூரட்டாதி, உத்திரட்டாதி, ரேவதி — 6 மாதம்; ரோகிணி — 4; கார்த்திகை, உத்திரம் — 3; மிருகசீரிடம், சித்திரை, புனர்பூசம், விசாகம், உத்திராடம் — 2 மாதம்; மற்ற நட்சத்திரங்களுக்கு இல்லை. இறந்த நாள் = 1ஆம் நாள். திவசம் = அதே தமிழ் மாதத்தில் அதே திதி மதியம் நிலவும் நாள். ஊர் வழக்கம் மாறலாம் — ஐயர் / பெரியவர்களிடம் உறுதி செய்யவும்.",
          "Adaippu: Avittam, Sathayam, Poorattathi, Uthirattathi, Revathi — 6 months; Rohini — 4; Krittikai, Uthiram — 3; Mirugasirisham, Chithirai, Punarpoosam, Visakam, Uthiradam — 2 months; none for other stars. Day of death = day 1. Yearly thithi = the day in the same Tamil month when that tithi holds in the afternoon. Local custom may differ — please confirm with the priest / elders."
        )}
      </p>
    </motion.div>
  );
}

function BirthResult({ date, time }: { date: string; time: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const b = useMemo(() => birthInfo(date, time || null), [date, time]);
  const dasa = useMemo(() => birthDasa(date, time || null), [date, time]);
  const starDay = useMemo(() => nextStarBirthday(b.nakshatra, b.tamil.month, date < isoToday() ? isoToday() : isoAddDays(date, 1)), [b, date]);
  const tm = TAMIL_MONTHS[b.tamil.month];
  const P = (i: number) => L(planetName(i)[0], planetName(i)[1]);
  return (
    <motion.div key={date + time} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <StarChangeNote date={date} time={time} />

      <div className="temple-gradient grid grid-cols-3 gap-2 rounded-3xl p-4 text-center text-white shadow-lg">
        <Big k={L("நட்சத்திரம்", "Star")} v={L(NAKSHATRA[b.nakshatra][0], NAKSHATRA[b.nakshatra][1])} sub={`${b.pada} ${L("பாதம்", "pada")}`} />
        <Big k={L("ராசி", "Rasi")} v={L(RASI[b.rasi][0], RASI[b.rasi][1])} />
        <Big k={L("லக்னம்", "Lagnam")} v={b.lagna == null ? "—" : L(RASI[b.lagna][0], RASI[b.lagna][1])} sub={b.lagna == null ? L("நேரம் தேவை", "needs time") : undefined} />
      </div>

      <dl className="card grid gap-px overflow-hidden bg-amber-100">
        <Row k={L("தமிழ் தேதி", "Tamil date")} v={`${L(b.tamil.year, b.tamil.yearEn)} · ${L(tm[0], tm[1])} ${b.tamil.day} · ${L(WEEKDAYS[b.weekday][0], WEEKDAYS[b.weekday][1])}`} />
        <Row k={L("திதி", "Tithi")} v={`${L(b.tithi.waxing ? "வளர்பிறை" : "தேய்பிறை", b.tithi.waxing ? "Waxing" : "Waning")} ${L(b.tithi.ta, b.tithi.en)}`} />
        <Row k={L("நட்சத்திர அதிபதி", "Star lord")} v={P(nakshatraLord(b.nakshatra))} />
        <Row k={L("ராசி அதிபதி", "Rasi lord")} v={P(rasiLord(b.rasi))} />
        <Row
          k={L("பிறப்பு தசை (இருப்பு)", "Dasa at birth (balance)")}
          v={L(`${P(dasa.lord)} தசை · ${dasa.years} வருடம் ${dasa.months} மாதம் ${dasa.days} நாள்`, `${P(dasa.lord)} dasa · ${dasa.years}y ${dasa.months}m ${dasa.days}d`)}
          strong
        />
        {starDay && <Row k={L("அடுத்த நட்சத்திரப் பிறந்தநாள்", "Next star birthday")} v={fmtD(starDay, lang)} />}
      </dl>

      <p className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900/70">
        <Info size={16} className="mt-0.5 shrink-0" />
        {L(
          "திருக்கணித முறைப்படி (லாஹிரி அயனாம்சம்), வாங்கப்பாளையம் இடத்தைக் கொண்டு கணக்கிடப்பட்டது. முழு ஜாதகத்துக்கு ஜோதிடரை அணுகவும்.",
          "Worked out by the Thirukanitha method (Lahiri ayanamsa) for Vangapalayam. For a full horoscope, please consult an astrologer."
        )}
      </p>
    </motion.div>
  );
}

function Big({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white/10 px-1 py-3">
      <div className="text-[11px] text-white/70">{k}</div>
      <div className="font-display text-base font-extrabold leading-tight text-gold-300 sm:text-lg">{v}</div>
      {sub && <div className="text-[11px] text-white/80">{sub}</div>}
    </div>
  );
}
