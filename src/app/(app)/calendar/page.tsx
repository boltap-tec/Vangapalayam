"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { useApp } from "@/components/Providers";
import Link from "next/link";
import { DayChips, DaySheet, FEST_STYLE, FestIcon, FlagIcon, MoonIcon, engMonth, saveSpecialDayEdits, useSpecialDaysVersion } from "@/components/Panchang";
import { PageHeader, Skeleton } from "@/components/ui";
import { FLAGS, PUBLISHED_YEARS, TAMIL_MONTHS, getMonth, getSpecialDayEdits, isoToday, type DayInfo, type FlagKey } from "@/lib/panchang";

const WEEK_SHORT_TA = ["ஞா", "தி", "செ", "பு", "வி", "வெ", "ச"];
const WEEK_SHORT_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Markers worth an icon in the small month cells (most important first). */
const CELL_FLAGS: FlagKey[] = ["pournami", "amavasai", "muhurtham", "pradosham", "ekadasi", "karthigai", "sashti", "sankatahara", "shivaratri", "thiruvonam", "chaturthi"];

export default function CalendarPage() {
  const { lang, profile, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const isSuper = profile?.role === "super";
  const version = useSpecialDaysVersion();
  const today = isoToday();
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [loaded, setLoaded] = useState<{ key: string; days: DayInfo[] } | null>(null);
  const key = `${ym.y}-${ym.m}-${version}`;
  const days = loaded?.key === key ? loaded.days : null;
  const [sel, setSel] = useState(today);

  useEffect(() => {
    // let the skeleton paint first; a month takes a fraction of a second
    const id = setTimeout(() => setLoaded({ key: `${ym.y}-${ym.m}-${version}`, days: getMonth(ym.y, ym.m) }), 30);
    return () => clearTimeout(id);
  }, [ym, version]);

  const selected = useMemo(() => days?.find((d) => d.iso === sel) ?? days?.[0], [days, sel]);

  /** Super admin: mark / unmark the selected day as muhurtham or karinaal. */
  async function toggle(kind: "muhurtham" | "karinaal") {
    if (!selected) return;
    const iso = selected.iso;
    const on = selected.flags.includes(kind);
    const cur = getSpecialDayEdits();
    const e = { add: cur[kind].add.filter((x) => x !== iso), remove: cur[kind].remove.filter((x) => x !== iso) };
    // undo an earlier change if there was one; otherwise record the new one
    const hadEdit = cur[kind].add.includes(iso) || cur[kind].remove.includes(iso);
    if (!hadEdit) (on ? e.remove : e.add).push(iso);
    const err = await saveSpecialDayEdits({ ...cur, [kind]: e });
    if (err) return toast(err, "error");
    toast(L("சேமிக்கப்பட்டது", "Saved"));
  }

  function shift(n: number) {
    const t = ym.y * 12 + (ym.m - 1) + n;
    const ny = Math.floor(t / 12);
    const nm = (t % 12) + 1;
    const first = `${ny}-${String(nm).padStart(2, "0")}-01`;
    setSel(today.startsWith(first.slice(0, 8)) ? today : first);
    setYm({ y: ny, m: nm });
  }

  const tamilSpan = days
    ? [...new Set(days.map((d) => d.tamil.month))].map((i) => L(TAMIL_MONTHS[i][0], TAMIL_MONTHS[i][1])).join(" – ")
    : "";
  const lead = days ? days[0].weekday : 0;
  const shown = (f: FlagKey) => !FLAGS[f].avoid || f === "karinaal";
  const special = (days || []).filter((d) => d.festivals.length || d.flags.some(shown));

  return (
    <div className="space-y-5">
      <PageHeader
        title={L("தமிழ் நாள்காட்டி", "Tamil Calendar")}
        subtitle={L("பஞ்சாங்கம் · விசேஷ நாட்கள் · நல்ல / கெட்ட நேரம்", "Panchangam · special days · good & bad times")}
        actions={
          <>
            <Link href="/rasi" className="rounded-2xl bg-gradient-to-r from-saffron-500 to-maroon-600 px-3.5 py-2.5 text-sm font-bold text-white shadow-sm">
              ✨ {L("ராசி பலன்", "Rasi palan")}
            </Link>
            <Link href="/life" className="rounded-2xl bg-white px-3.5 py-2.5 text-sm font-bold text-maroon-700 shadow-sm">
              🕯️ {L("இறப்பு / பிறப்பு கணிப்பு", "Death / birth calculator")}
            </Link>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-2">
          {selected ? <DaySheet d={selected} /> : <Skeleton className="h-96" />}
          {isSuper && selected && (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => toggle("muhurtham")} className="rounded-2xl bg-pink-50 px-3 py-2 text-xs font-bold text-pink-900 ring-1 ring-pink-200">
                💍 {selected.flags.includes("muhurtham") ? L("முகூர்த்தம் நீக்கு", "Remove muhurtham") : L("முகூர்த்தம் என குறி", "Mark muhurtham")}
              </button>
              <button onClick={() => toggle("karinaal")} className="rounded-2xl bg-neutral-100 px-3 py-2 text-xs font-bold text-neutral-800 ring-1 ring-neutral-300">
                ⚫ {selected.flags.includes("karinaal") ? L("கரிநாள் நீக்கு", "Remove karinaal") : L("கரிநாள் என குறி", "Mark karinaal")}
              </button>
            </div>
          )}
        </div>

        <section className="card p-3 sm:p-4 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button onClick={() => shift(-1)} className="rounded-full bg-amber-100 p-2.5 text-maroon-700 active:scale-95" aria-label="previous month">
              <ChevronLeft size={22} />
            </button>
            <div className="text-center">
              <div className="font-display text-xl font-extrabold text-maroon-800">
                {engMonth(ym.m, lang)} {ym.y}
              </div>
              <div className="text-xs font-semibold text-saffron-700">{tamilSpan}</div>
            </div>
            <button onClick={() => shift(1)} className="rounded-full bg-amber-100 p-2.5 text-maroon-700 active:scale-95" aria-label="next month">
              <ChevronRight size={22} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold">
            {(lang === "ta" ? WEEK_SHORT_TA : WEEK_SHORT_EN).map((w, i) => (
              <div key={w} className={`py-1 ${i === 0 ? "text-red-600" : "text-amber-900/60"}`}>{w}</div>
            ))}
            {Array.from({ length: lead }).map((_, i) => <div key={"x" + i} />)}
            {days
              ? days.map((d) => {
                  const isSel = d.iso === selected?.iso;
                  const isToday = d.iso === today;
                  const marks = CELL_FLAGS.filter((f) => d.flags.includes(f));
                  const fest = d.festivals[0];
                  const holiday = d.festivals.some((f) => f.holiday);
                  const moon = d.flags.includes("pournami") ? "full" : d.flags.includes("amavasai") ? "new" : null;
                  const bg = isSel
                    ? "bg-maroon-600 text-white shadow-lg"
                    : fest
                      ? FEST_STYLE[fest.kind].cell
                      : moon === "full"
                        ? "bg-gradient-to-b from-yellow-50 to-amber-100 ring-1 ring-amber-200"
                        : moon === "new"
                          ? "bg-gradient-to-b from-slate-50 to-slate-200 ring-1 ring-slate-300"
                          : "bg-amber-50/60 hover:bg-amber-100";
                  return (
                    <motion.button
                      key={d.iso}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => {
                        setSel(d.iso);
                        if (window.innerWidth < 1024) window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      title={[...d.festivals.map((f) => L(f.ta, f.en)), ...d.flags.map((f) => L(FLAGS[f].ta, FLAGS[f].en))].join(" · ")}
                      className={`relative flex min-h-[70px] flex-col items-center rounded-xl px-0.5 pb-1 pt-1 transition ${bg} ${isToday && !isSel ? "ring-2 ring-saffron-500" : ""}`}
                    >
                      <span className={`font-display text-base font-extrabold leading-tight ${!isSel && (d.weekday === 0 || holiday) ? "text-red-600" : ""}`}>
                        {Number(d.iso.slice(8))}
                      </span>
                      <span className={`text-[10px] leading-none ${isSel ? "text-gold-300" : "text-saffron-700"}`}>{d.tamil.day}</span>
                      <span className="mt-1 flex h-[18px] items-center justify-center gap-0.5 leading-none">
                        {fest && <FestIcon icon={fest.icon} size={16} />}
                        {marks.slice(0, fest ? 1 : 2).map((f) => <FlagIcon key={f} k={f} size={fest ? 14 : 17} />)}
                      </span>
                      {fest && (
                        <span className={`mt-0.5 hidden w-full px-0.5 text-[8.5px] font-bold leading-[10px] sm:line-clamp-2 ${isSel ? "text-white" : FEST_STYLE[fest.kind].text}`}>
                          {L((fest.short ?? [fest.ta, fest.en])[0], (fest.short ?? [fest.ta, fest.en])[1])}
                        </span>
                      )}
                      {d.flags.includes("karinaal") ? (
                        <span className={`absolute right-1 top-1 h-2 w-2 rounded-full ${isSel ? "bg-white" : "bg-neutral-900"}`} />
                      ) : (
                        d.flags.some((f) => FLAGS[f].avoid) && <span className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${isSel ? "bg-white/70" : "bg-stone-400"}`} />
                      )}
                    </motion.button>
                  );
                })
              : Array.from({ length: 30 }).map((_, i) => <Skeleton key={i} className="h-[70px]" />)}
          </div>

          <div className="mt-3 space-y-2 text-[11px] text-amber-900/70">
            <div className="flex flex-wrap gap-1.5">
              <span className={`rounded-full px-2 py-0.5 font-bold ${FEST_STYLE.tamil.chip}`}>🍯 {L("தமிழ் விழா", "Tamil festival")}</span>
              <span className={`rounded-full px-2 py-0.5 font-bold ${FEST_STYLE.hindu.chip}`}>🪔 {L("இந்து பண்டிகை", "Hindu festival")}</span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${FEST_STYLE.national.chip}`}><FestIcon icon="🇮🇳" size={10} /> {L("தேசிய நாள்", "National day")}</span>
              <span className={`rounded-full px-2 py-0.5 font-bold ${FEST_STYLE.other.chip}`}>🎄 {L("பிற", "Other")}</span>
              <span className="rounded-full bg-white px-2 py-0.5 font-bold text-red-600 ring-1 ring-red-200">{L("சிவப்பு எண் = விடுமுறை", "Red date = holiday")}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1"><MoonIcon phase="full" size={14} /> {L("பௌர்ணமி", "Pournami")}</span>
              <span className="inline-flex items-center gap-1"><MoonIcon phase="new" size={14} /> {L("அமாவாசை", "Amavasai")}</span>
              <span>💍 {L("சுப முகூர்த்தம்", "Muhurtham")}</span>
              <span>🔱 {L("பிரதோஷம்", "Pradosham")}</span>
              <span>🪷 {L("ஏகாதசி", "Ekadasi")}</span>
              <span>🪔 {L("கிருத்திகை", "Kiruthigai")}</span>
              <span>🦚 {L("சஷ்டி", "Sashti")}</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-neutral-900 align-middle" />{L("கரிநாள்", "Karinaal")}</span>
              <span><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-stone-400 align-middle" />{L("அஷ்டமி / நவமி", "Ashtami / Navami")}</span>
            </div>
          </div>
        </section>
      </div>

      <section className="card p-4 sm:p-5">
        <h2 className="mb-3 font-display text-xl font-bold text-maroon-800">{L("இந்த மாத விசேஷ நாட்கள்", "Special days this month")}</h2>
        {!days ? (
          <Skeleton className="h-40" />
        ) : (
          <ul className="divide-y divide-amber-100">
            {special.map((d) => (
              <li key={d.iso}>
                <button onClick={() => { setSel(d.iso); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex w-full items-center gap-3 py-2.5 text-left">
                  {(() => {
                    const f = d.festivals[0];
                    const moon = d.flags.includes("pournami") ? "full" : d.flags.includes("amavasai") ? "new" : null;
                    return (
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xl shadow-sm ${
                          f ? FEST_STYLE[f.kind].chip : moon === "full" ? "bg-amber-50 ring-1 ring-amber-200" : moon === "new" ? "bg-slate-800" : "bg-amber-50 ring-1 ring-amber-100"
                        }`}
                      >
                        {f ? <FestIcon icon={f.icon} size={20} /> : moon ? <MoonIcon phase={moon} size={24} /> : d.flags.filter(shown)[0] ? <FlagIcon k={d.flags.filter(shown)[0]} size={20} /> : "📅"}
                      </span>
                    );
                  })()}
                  <div className="w-12 shrink-0 text-center">
                    <div className={`font-display text-xl font-extrabold leading-none ${d.festivals.some((f) => f.holiday) || d.weekday === 0 ? "text-red-600" : "text-maroon-800"}`}>{Number(d.iso.slice(8))}</div>
                    <div className="text-[10px] text-amber-900/60">{L(TAMIL_MONTHS[d.tamil.month][0], TAMIL_MONTHS[d.tamil.month][1])} {d.tamil.day}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <DayChips d={{ ...d, flags: d.flags.filter(shown) }} size="sm" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900/70">
        <Info size={16} className="mt-0.5 shrink-0" />
        {L(
          "இந்த நாள்காட்டி வாங்கப்பாளையத்தின் சூரிய உதயத்தைக் கொண்டு கணக்கிடப்படுகிறது. திதி / நட்சத்திரம் சூரிய உதயத்தை ஒட்டி மாறும் நாட்களில் அச்சிட்ட காலண்டருடன் ஒரு நாள் வேறுபடலாம் — முக்கிய நிகழ்வுகளுக்கு கோவில் பஞ்சாங்கத்தையும் பார்க்கவும்.",
          "Worked out from the sun and moon at Vangapalayam. When a tithi or star changes very close to sunrise it may differ by a day from a printed calendar — for important events please also check the temple's panchangam."
        )}{" "}
        {PUBLISHED_YEARS.includes(ym.y)
          ? L("சுப முகூர்த்தம், கரிநாள் — அச்சிட்ட தமிழ் காலண்டர் பட்டியலின்படி.", "Muhurtham and karinaal days follow a printed Tamil calendar list.")
          : L("இந்த ஆண்டுக்கு சுப முகூர்த்த பட்டியல் இல்லை; கரிநாள் தோராயமானது.", "No muhurtham list for this year yet; karinaal days are approximate.")}
      </p>
    </div>
  );
}
