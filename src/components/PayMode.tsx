"use client";

import { Banknote, CreditCard, QrCode } from "lucide-react";
import { AnimIcon, type AnimName } from "./AnimIcon";

/** Colour, icon and hover animation per payment mode (same colours as the home page stats). */
export const MODE: Record<string, { c: string; bg: string; tone: string; Icon: typeof Banknote; a: AnimName }> = {
  Cash: { c: "#047857", bg: "#D1FAE5", tone: "from-emerald-300 to-emerald-500", Icon: Banknote, a: "flip" },
  Account: { c: "#0369A1", bg: "#E0F2FE", tone: "from-sky-300 to-sky-500", Icon: CreditCard, a: "slide" },
  UPI: { c: "#6D28D9", bg: "#EDE9FE", tone: "from-violet-300 to-violet-500", Icon: QrCode, a: "pop" },
};
export const modeOf = (m: string) => MODE[m] ?? MODE.Cash;

/** Coloured pill showing a payment mode with its animated icon. */
export function ModePill({ mode }: { mode: string }) {
  const s = modeOf(mode);
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: s.bg, color: s.c }}>
      <AnimIcon anim={s.a}><s.Icon size={12} /></AnimIcon> {mode}
    </span>
  );
}
