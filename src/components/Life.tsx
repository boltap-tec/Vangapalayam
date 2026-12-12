"use client";

import Link from "next/link";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useApp } from "./Providers";
import { activeTheettu, theettuLeft, useLife, type LifeEvent, type TheettuCfg } from "@/lib/life";
import { deathInfo, isoAddDays, isoToday, nextThithi } from "@/lib/panchang";

/** Small "தீட்டு — 5 நாள்" badge for a family / kulam; renders nothing when none. */
export function TheettuBadge({ memberId, kulamId, className = "" }: { memberId?: string | null; kulamId?: number | null; className?: string }) {
  const { lang } = useApp();
  const s = useLife();
  const hit = activeTheettu(s, memberId, kulamId);
  if (!hit) return null;
  return (
    <span
      title={hit.e.person_name}
      className={`inline-flex items-center gap-1 rounded-full bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-white ${className}`}
    >
      {hit.e.kind === "death" ? "⚱️" : "👶"} {lang === "ta" ? `தீட்டு · ${hit.left} நாள்` : `Theettu · ${hit.left}d`}
    </span>
  );
}

/** Late member marker for the member himself / herself. */
export function LateMarker({ memberId }: { memberId: string }) {
  const { lang } = useApp();
  const s = useLife();
  const e = s?.events.find((x) => x.kind === "death" && x.is_member && x.member_id === memberId);
  if (!e) return null;
  return <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">🕯️ {lang === "ta" ? "அமரர்" : "Late"}</span>;
}

export interface Upcoming {
  iso: string;
  e: LifeEvent;
  ta: string;
  en: string;
}

/** Ceremony days and yearly thithis coming up from `from` for `days` days. */
export function upcomingRites(events: LifeEvent[], from = isoToday(), days = 30): Upcoming[] {
  const to = isoAddDays(from, days);
  const out: Upcoming[] = [];
  for (const e of events) {
    if (e.kind !== "death") continue;
    const info = deathInfo(e.event_date, e.event_time);
    for (const r of info.rites) if (r.iso >= from && r.iso <= to) out.push({ iso: r.iso, e, ta: r.ta, en: r.en });
    const th = nextThithi(info, e.event_date, from);
    if (th && th <= to) out.push({ iso: th, e, ta: "ஆண்டு திவசம் (திதி)", en: "Yearly thithi" });
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso));
}

/** Home-page card: theettu now in force and ceremonies this week. */
export function LifeCard({ className = "mb-6" }: { className?: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const s = useLife();
  const today = isoToday();
  const theettu = useMemo(() => (s ? s.events.filter((e) => theettuLeft(e, s.cfg as TheettuCfg)) : []), [s]);
  const soon = useMemo(() => (s ? upcomingRites(s.events, today, 7) : []), [s, today]);
  const recentBirths = useMemo(() => (s ? s.events.filter((e) => e.kind === "birth" && e.event_date >= isoAddDays(today, -7)) : []), [s, today]);
  if (!s || s.missing || (!theettu.length && !soon.length && !recentBirths.length)) return null;
  const fmt = (iso: string) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
  return (
    <Link href="/life" className={`block ${className}`}>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-slate-200 bg-gradient-to-r from-slate-50 to-stone-100 p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <div className="font-display text-base font-bold text-slate-800">{L("ஊர் நிகழ்வுகள்", "Village news")}</div>
          <ArrowRight size={18} className="text-slate-500" />
        </div>
        <ul className="space-y-1.5 text-sm">
          {theettu.map((e) => (
            <li key={"t" + e.id} className="flex items-center gap-2">
              <span>{e.kind === "death" ? "⚱️" : "👶"}</span>
              <span className="min-w-0 flex-1 truncate text-slate-800">
                {e.kind === "death" ? e.person_name : e.family_label || e.person_name}
                {e.kulam_name ? <span className="text-xs text-slate-500"> · {e.kulam_name}</span> : null}
              </span>
              <span className="shrink-0 rounded-full bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-white">
                {L(`தீட்டு ${theettuLeft(e, s.cfg)} நாள்`, `Theettu ${theettuLeft(e, s.cfg)}d`)}
              </span>
            </li>
          ))}
          {recentBirths.filter((e) => !theettu.includes(e)).map((e) => (
            <li key={"b" + e.id} className="flex items-center gap-2 text-slate-800">👶 <span className="truncate">{e.family_label || e.person_name}</span></li>
          ))}
          {soon.map((u, i) => (
            <li key={"u" + i} className="flex items-center gap-2 text-slate-700">
              <span>🕯️</span>
              <span className="min-w-0 flex-1 truncate">{u.e.person_name} — {L(u.ta, u.en)}</span>
              <span className="shrink-0 text-xs font-semibold text-slate-600">{u.iso === today ? L("இன்று", "Today") : fmt(u.iso)}</span>
            </li>
          ))}
        </ul>
      </motion.div>
    </Link>
  );
}
