"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { useApp } from "./Providers";
import { supabase } from "@/lib/supabase";

/**
 * Who may see village-wide money totals (total tax, collected, donations, temple fund).
 * Stored in settings as a JSON list of user ids; set on /settings by the super admin.
 * The super admin always sees them.
 */
export const FINANCE_KEY = "finance_viewers";

let cache: string[] | null = null;
let load: Promise<string[]> | null = null;

export function loadFinanceViewers(force = false): Promise<string[]> {
  if (force) load = null;
  if (!load) {
    load = Promise.resolve(supabase().from("settings").select("value").eq("key", FINANCE_KEY).maybeSingle()).then(({ data }) => {
      try {
        const v = data?.value ? JSON.parse(data.value) : [];
        cache = Array.isArray(v) ? v.map(String) : [];
      } catch {
        cache = [];
      }
      return cache;
    });
  }
  return load;
}

export function setFinanceViewersCache(ids: string[]) {
  cache = ids;
  load = Promise.resolve(ids);
}

/** true / false once known; null while loading. */
export function useFinanceAccess(): boolean | null {
  const { profile } = useApp();
  const [ids, setIds] = useState<string[] | null>(cache);
  useEffect(() => {
    let alive = true;
    loadFinanceViewers().then((v) => alive && setIds(v));
    return () => {
      alive = false;
    };
  }, []);
  if (!profile) return null;
  if (profile.role === "super") return true;
  if (!ids) return null;
  return ids.includes(profile.user_id);
}

/**
 * Shows the real figure only to allowed people. Everyone else sees a blurred
 * placeholder — the real number is never put on the page for them.
 */
export function Secret({ allowed, children, dark = false, className = "" }: { allowed: boolean | null; children: React.ReactNode; dark?: boolean; className?: string }) {
  if (allowed) return <>{children}</>;
  return (
    <span className={`relative inline-flex items-center align-middle ${className}`} aria-label="hidden">
      <span aria-hidden className="select-none blur-[6px]">
        ₹••,••,•••
      </span>
      <Lock size={13} className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${dark ? "text-maroon-700" : "text-gold-300"}`} />
    </span>
  );
}

/** Small note under a blurred block. */
export function SecretNote({ allowed, dark = false }: { allowed: boolean | null; dark?: boolean }) {
  const { lang } = useApp();
  if (allowed !== false) return null;
  return (
    <div className={`mt-2 flex items-center gap-1.5 text-[11px] font-semibold ${dark ? "text-amber-900/60" : "text-white/70"}`}>
      <Lock size={12} />
      {lang === "ta" ? "தொகை விபரங்கள் அனுமதி பெற்றவர்களுக்கு மட்டும்" : "Amounts are shown only to permitted people"}
    </div>
  );
}
