"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useApp } from "./Providers";
import { Modal } from "./ui";

/** "Designed by Arul Muthusamy" — a small golden badge; tap it for a short about card. */
export function DesignerCredit({ className = "" }: { className?: string }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className={`no-print flex justify-center ${className}`}>
        <motion.button
          type="button"
          onClick={() => setOpen(true)}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.96 }}
          className="group relative flex items-center gap-2.5 overflow-hidden rounded-full bg-white/80 py-1.5 pl-1.5 pr-4 shadow-md shadow-amber-900/10 ring-1 ring-gold-300/70 backdrop-blur"
        >
          {/* passing shine */}
          {!reduce && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-10 -skew-x-12 bg-gradient-to-r from-transparent via-white/90 to-transparent"
              initial={{ left: "-20%" }}
              animate={{ left: "120%" }}
              transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 5, ease: "easeInOut" }}
            />
          )}
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-gold-300 to-gold-600 font-display text-sm font-extrabold text-maroon-900 shadow-inner">A</span>
          <span className="text-left leading-tight">
            <span className="block text-[10px] font-semibold text-amber-900/60">{L("🙏 பக்தியுடன் வடிவமைத்தவர்", "🙏 Crafted with devotion by")}</span>
            <span className="block font-display text-sm font-extrabold tracking-wide text-maroon-800">Arul Muthusamy ✨</span>
          </span>
        </motion.button>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={L("இந்த செயலி பற்றி", "About this app")}>
        <div className="text-center">
          <motion.div
            initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", damping: 12 }}
            className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-gold-300 to-gold-600 font-display text-4xl font-extrabold text-maroon-900 shadow-lg"
          >
            A
          </motion.div>
          <div className="mt-3 font-display text-2xl font-extrabold text-maroon-800">Arul Muthusamy</div>
          <div className="text-sm font-semibold text-gold-600">{L("வடிவமைப்பு & உருவாக்கம்", "Design & development")}</div>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-amber-950/80">
            {L(
              "வாங்கப்பாளையம் ஊர் மக்களுக்காகவும், ஸ்ரீ பகவதி அம்மன் திருக்கோவிலுக்காகவும் அன்புடன் உருவாக்கப்பட்டது. வரி, நன்கொடை, அறிவிப்புகள், கேள்விகள், முக்கிய தொடர்புகள் — அனைத்தும் ஒரே இடத்தில்.",
              "Made with love for the people of Vangapalayam and Sri Bagavathi Amman Temple. Tax, donations, notices, questions and important contacts — all in one place."
            )}
          </p>
          <div className="mt-4 rounded-2xl bg-white p-3 font-display text-base font-bold text-maroon-800 shadow-sm">நம் கோவில் · நம் ஊர் · நம் மக்கள்</div>
          <p className="mt-3 text-xs text-amber-900/50">ஓம் ஸ்ரீ பகவதி அம்மன் துணை 🙏</p>
        </div>
      </Modal>
    </>
  );
}
