"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, isConfigured } from "./supabase";
import { rupees } from "./format";
import type { Lang } from "./i18n";

export type NoticeKind = "info" | "festival" | "urgent" | "thanks";

export interface Notice {
  id: string;
  title: string;
  body: string | null;
  emoji: string | null;
  kind: NoticeKind;
  event_date: string | null;
  show_ticker: boolean;
  show_popup: boolean;
  is_public: boolean;
  starts_on: string;
  ends_on: string | null;
  active: boolean;
  created_at: string;
}

export const KIND_STYLE: Record<NoticeKind, { ta: string; en: string; chip: string; emoji: string }> = {
  info: { ta: "தகவல்", en: "Info", chip: "bg-sky-100 text-sky-800", emoji: "📢" },
  festival: { ta: "திருவிழா", en: "Festival", chip: "bg-gold-300/50 text-maroon-800", emoji: "🪔" },
  urgent: { ta: "அவசரம்", en: "Urgent", chip: "bg-red-100 text-red-700", emoji: "⚠️" },
  thanks: { ta: "நன்றி", en: "Thanks", chip: "bg-emerald-100 text-emerald-800", emoji: "🙏" },
};

function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function isLive(n: Notice) {
  const t = todayISO();
  return n.active && n.starts_on <= t && (!n.ends_on || n.ends_on >= t);
}

export function countdown(n: Notice, lang: Lang): string | null {
  if (!n.event_date) return null;
  const days = Math.round((new Date(n.event_date + "T00:00:00").getTime() - new Date(todayISO() + "T00:00:00").getTime()) / 86400000);
  if (days > 1) return lang === "ta" ? `இன்னும் ${days} நாட்கள்` : `in ${days} days`;
  if (days === 1) return lang === "ta" ? "நாளை!" : "tomorrow!";
  if (days === 0) return lang === "ta" ? "இன்று!" : "today!";
  return null;
}

// One shared fetch for every component that shows notices (ticker, bell, notice
// centre): they used to fetch the same list five times when the app opened.
const noticeSubs = new Set<(n: Notice[]) => void>();
let noticeReq: { key: boolean; at: number; p: Promise<Notice[]> } | null = null;
function fetchNotices(signedIn: boolean, force = false): Promise<Notice[]> {
  if (!force && noticeReq && noticeReq.key === signedIn && Date.now() - noticeReq.at < 60_000) return noticeReq.p;
  const p = Promise.resolve(
    supabase()
      .from("announcements")
      .select("*")
      .order("kind", { ascending: false })
      .order("created_at", { ascending: false })
  ).then(({ data }) => ((data || []) as Notice[]).filter(isLive));
  noticeReq = { key: signedIn, at: Date.now(), p };
  p.then((n) => noticeSubs.forEach((f) => f(n)));
  return p;
}

/** Live notices: public ones before login, all current ones after. */
export function useNotices(signedIn: boolean) {
  const [notices, setNotices] = useState<Notice[]>([]);
  useEffect(() => {
    if (!isConfigured) return;
    let on = true;
    const sub = (n: Notice[]) => on && setNotices(n);
    noticeSubs.add(sub);
    fetchNotices(signedIn).then(sub);
    return () => {
      on = false;
      noticeSubs.delete(sub);
    };
  }, [signedIn]);
  const reload = useCallback(async () => {
    if (!isConfigured) return;
    await fetchNotices(signedIn, true);
  }, [signedIn]);
  return { notices, reload };
}

export interface LiveStats {
  total_tax: number;
  paid: number;
  pct: number;
  today: number;
  families_paid: number;
  families: number;
  old_pending: number;
}

/** Ticker lines built from live data (only after login). */
export async function liveLines(lang: Lang, phone: string | null, staff: boolean): Promise<string[]> {
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const out: string[] = [];
  const sb = supabase();
  const { data } = await sb.rpc("village_progress");
  const s = (Array.isArray(data) ? data[0] : data) as LiveStats | null;
  if (s && s.total_tax) {
    out.push(L(`🛕 புதிய வரி வசூல் ${s.pct}% நிறைவு`, `🛕 New tax ${s.pct}% collected`));
    out.push(L(`👨‍👩‍👧 ${s.families_paid} / ${s.families} குடும்பங்கள் முழுமையாக செலுத்தியுள்ளனர் — நன்றி!`, `👨‍👩‍👧 ${s.families_paid} of ${s.families} families fully paid — thank you!`));
    if (Number(s.today) > 0) out.push(L(`💰 இன்று வசூல் ${rupees(s.today)}`, `💰 Collected today ${rupees(s.today)}`));
    if (staff && Number(s.old_pending) > 0)
      out.push(L(`🕰️ பழைய வரி நிலுவை (தனி கணக்கு) ${rupees(s.old_pending)}`, `🕰️ Old tax pending (separate ledger) ${rupees(s.old_pending)}`));
  }
  if (phone && !staff) {
    const { data: mine } = await sb.from("member_summary").select("ref_number,new_pending,old_pending").eq("phone", phone);
    for (const m of (mine || []) as { ref_number: string; new_pending: number; old_pending: number }[]) {
      out.push(
        Number(m.new_pending) > 0
          ? L(`🔔 ${m.ref_number}: உங்கள் புதிய வரி நிலுவை ${rupees(m.new_pending)} — தவணை முறையிலும் செலுத்தலாம்`, `🔔 ${m.ref_number}: your new tax pending is ${rupees(m.new_pending)} — instalments welcome`)
          : L(`🎉 ${m.ref_number}: உங்கள் புதிய வரி முழுவதும் செலுத்தப்பட்டது. நன்றி!`, `🎉 ${m.ref_number}: your new tax is fully paid. Thank you!`)
      );
      if (Number(m.old_pending) > 0)
        out.push(L(`🕰️ ${m.ref_number}: பழைய வரி நிலுவை ${rupees(m.old_pending)}`, `🕰️ ${m.ref_number}: old tax pending ${rupees(m.old_pending)}`));
    }
  }
  return out;
}

const READ_KEY = "notice-read";
export function readIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY) || "[]");
  } catch {
    return [];
  }
}
export function markRead(ids: string[]) {
  const s = new Set([...readIds(), ...ids]);
  localStorage.setItem(READ_KEY, JSON.stringify([...s].slice(-300)));
}
