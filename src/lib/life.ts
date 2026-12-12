"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { isoAddDays, isoToday } from "./panchang";

export interface LifeEvent {
  id: number;
  kind: "death" | "birth";
  person_name: string;
  member_id: string | null;
  is_member: boolean;
  kulam_id: number | null;
  family_label: string | null;
  kulam_name: string | null;
  event_date: string;
  event_time: string | null;
  gender: "male" | "female" | null;
  age: number | null;
  relation: string | null;
  notes: string | null;
  theettu_days: number | null;
  show_notice: boolean;
  added_by: string | null;
  added_by_name: string | null;
  created_at: string;
}

export interface TheettuCfg {
  death: number;
  birth: number;
  /** "family" = only that family; "kulam" = the whole kulam. */
  scope: "family" | "kulam";
}
export const THEETTU_DEFAULT: TheettuCfg = { death: 16, birth: 10, scope: "family" };

/** Last day of theettu (inclusive), or null when there is none. */
export function theettuLastDay(e: LifeEvent, cfg: TheettuCfg) {
  const days = e.theettu_days ?? cfg[e.kind];
  if (!days) return null;
  return isoAddDays(e.event_date, days - 1);
}
/** Days of theettu left counting today, or 0 when it is over. */
export function theettuLeft(e: LifeEvent, cfg: TheettuCfg, today = isoToday()) {
  const last = theettuLastDay(e, cfg);
  if (!last || today < e.event_date || today > last) return 0;
  return Math.round((Date.parse(last) - Date.parse(today)) / 86_400_000) + 1;
}

type Store = { events: LifeEvent[]; cfg: TheettuCfg; missing: boolean };
let cache: Store | null = null;
let inflight: Promise<Store> | null = null;
const listeners = new Set<(s: Store) => void>();

async function fetchStore(): Promise<Store> {
  const sb = supabase();
  const [ev, st] = await Promise.all([
    sb.from("life_events").select("*").order("event_date", { ascending: false }).limit(500),
    sb.from("settings").select("value").eq("key", "theettu").maybeSingle(),
  ]);
  let cfg = THEETTU_DEFAULT;
  try {
    if (st.data?.value) cfg = { ...THEETTU_DEFAULT, ...JSON.parse(st.data.value) };
  } catch {}
  return { events: (ev.data || []) as LifeEvent[], cfg, missing: !!ev.error };
}

/** Reload after an add / edit / delete; every screen using the hook updates. */
export async function reloadLife() {
  inflight = fetchStore();
  cache = await inflight;
  inflight = null;
  listeners.forEach((l) => l(cache!));
  return cache;
}

/** Births and deaths plus the theettu settings, shared across screens. */
export function useLife() {
  const [s, setS] = useState<Store | null>(cache);
  useEffect(() => {
    listeners.add(setS);
    if (!cache) (inflight ?? reloadLife()).then(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

/** Active theettu for a family (member id) or, when the scope is kulam, for a kulam. */
export function activeTheettu(s: Store | null, memberId?: string | null, kulamId?: number | null) {
  if (!s) return null;
  let best: { e: LifeEvent; left: number } | null = null;
  for (const e of s.events) {
    const hit = (memberId && e.member_id === memberId) || (s.cfg.scope === "kulam" && kulamId && e.kulam_id === kulamId);
    if (!hit) continue;
    const left = theettuLeft(e, s.cfg);
    if (left && (!best || left > best.left)) best = { e, left };
  }
  return best;
}
