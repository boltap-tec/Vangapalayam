"use client";

import { Phone } from "lucide-react";

/** Round green tap-to-call button. Renders nothing when there is no phone. */
export function CallButton({ phone, name, size = 40 }: { phone?: string | null; name?: string | null; size?: number }) {
  if (!phone) return null;
  return (
    <a
      href={`tel:+91${phone}`}
      onClick={(e) => e.stopPropagation()}
      aria-label={`Call ${name || phone}`}
      title={phone}
      className="flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-md shadow-emerald-600/30 transition hover:brightness-110 active:scale-90"
      style={{ width: size, height: size }}
    >
      <Phone size={Math.round(size * 0.44)} />
    </a>
  );
}
