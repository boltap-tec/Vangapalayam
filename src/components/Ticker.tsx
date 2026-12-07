"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { useApp } from "./Providers";
import { countdown, liveLines, useNotices } from "@/lib/notices";
import { isStaff } from "@/lib/types";

/**
 * Running news ticker. Before login: public notices only.
 * After login: all live notices + live collection progress (+ the member's own status).
 */
export function Ticker({ onClick, variant = "dark" }: { onClick?: () => void; variant?: "dark" | "light" }) {
  const { session, profile, lang } = useApp();
  const signedIn = !!session;
  const { notices } = useNotices(signedIn);
  const [live, setLive] = useState<string[]>([]);

  useEffect(() => {
    if (!signedIn || !profile) {
      setLive([]);
      return;
    }
    liveLines(lang, profile.phone, isStaff(profile.role)).then(setLive).catch(() => setLive([]));
  }, [signedIn, profile, lang]);

  const items = [
    ...notices
      .filter((n) => n.show_ticker)
      .map((n) => {
        const cd = countdown(n, lang);
        return `${n.emoji || "📢"} ${n.title}${cd ? ` — ${cd}` : ""}`;
      }),
    ...live,
  ];
  if (!items.length) items.push(lang === "ta" ? "🙏 ஓம் ஸ்ரீ பகவதி அம்மன் துணை" : "🙏 Om Sri Bagavathi Amman Thunai");

  const text = items.join("     ✦     ");
  const duration = Math.max(18, Math.round(text.length * 0.22));
  const dark = variant === "dark";

  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      className={`no-print group relative flex h-9 items-center overflow-hidden text-sm ${onClick ? "cursor-pointer" : ""} ${
        dark ? "bg-maroon-900/90 text-gold-300" : "bg-gradient-to-r from-gold-300/60 via-saffron-100 to-gold-300/60 text-maroon-900"
      }`}
    >
      <span
        className={`relative z-10 flex h-full shrink-0 items-center gap-1.5 px-3 text-xs font-bold ${
          dark ? "bg-gold-400 text-maroon-900" : "bg-maroon-700 text-white"
        }`}
      >
        <Megaphone size={14} className="animate-pulse" />
        {lang === "ta" ? "செய்திகள்" : "News"}
      </span>
      <div className="ticker-mask relative h-full flex-1 overflow-hidden">
        <div className="ticker-track absolute inset-y-0 left-0 flex items-center whitespace-nowrap font-semibold" style={{ animationDuration: `${duration}s` }}>
          <span className="px-6">{text}</span>
          <span className="px-6" aria-hidden>{text}</span>
        </div>
      </div>
    </div>
  );
}
