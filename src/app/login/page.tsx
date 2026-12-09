"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Phone, Lock, LogIn, Languages, Eye, EyeOff } from "lucide-react";
import { supabase, isConfigured } from "@/lib/supabase";
import { normalizePhone, phoneToEmail, toSecret } from "@/lib/auth-utils";
import { useApp } from "@/components/Providers";
import { Ticker } from "@/components/Ticker";
import { DesignerCredit } from "@/components/DesignerCredit";
import { isApp } from "@/lib/data";

/** Short device label for the login history, e.g. "Android app", "Chrome · Windows". */
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "Other";
  if (isApp()) return `${os} app`;
  const br = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${br} · ${os}`;
}

export default function LoginPage() {
  const { t, lang, setLang, toast } = useApp();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = normalizePhone(phone);
    if (!p) return toast(t("wrongLogin"), "error");
    setBusy(true);
    const { error } = await supabase().auth.signInWithPassword({ email: phoneToEmail(p), password: toSecret(pin) });
    setBusy(false);
    if (error) return toast(t("wrongLogin"), "error");
    // Login history (super admin sees it in மாற்ற வரலாறு). Never blocks login.
    void supabase().rpc("log_login", { p_device: deviceLabel() }).then(() => {}, () => {});
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden">
      <div className="relative z-20 pt-[env(safe-area-inset-top)] bg-maroon-900">
        <Ticker />
      </div>
      {/* Hero */}
      <div className="temple-gradient relative px-6 pb-24 pt-10 text-center text-white">
        <button
          onClick={() => setLang(lang === "ta" ? "en" : "ta")}
          className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-sm"
        >
          <Languages size={16} /> {lang === "ta" ? "English" : "தமிழ்"}
        </button>
        {/* Rotating mandala rays */}
        <motion.div
          className="pointer-events-none absolute left-1/2 top-24 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-25"
          style={{
            background:
              "repeating-conic-gradient(from 0deg, rgba(252,211,77,0.55) 0deg 6deg, transparent 6deg 18deg)",
            maskImage: "radial-gradient(circle, black 30%, transparent 70%)",
            WebkitMaskImage: "radial-gradient(circle, black 30%, transparent 70%)",
          }}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 60, ease: "linear" }}
        />
        <motion.img
          src="/icon.svg"
          alt=""
          className="relative mx-auto mt-6 h-28 w-28 rounded-[2rem] shadow-2xl ring-2 ring-gold-300/60"
          initial={{ scale: 0.6, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: "spring", damping: 12 }}
        />
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="relative mt-5 font-display text-3xl font-extrabold gold-text sm:text-4xl"
        >
          {t("appName")}
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="relative mt-1 text-white/80">
          {t("templeSub")}
        </motion.p>
      </div>

      {/* Card */}
      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, type: "spring", damping: 20 }}
        className="card relative z-10 mx-4 -mt-16 space-y-4 p-6 sm:mx-auto sm:w-full sm:max-w-md"
      >
        <h2 className="font-display text-2xl font-bold text-maroon-800">🙏 {t("welcome")}</h2>
        {!isConfigured && (
          <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{t("setupNeeded")}</p>
        )}
        <div>
          <label className="label">{t("phone")}</label>
          <div className="relative">
            <Phone size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
            <span className="absolute left-11 top-1/2 -translate-y-1/2 font-semibold text-amber-900/50">+91</span>
            <input
              className="input !pl-[5.2rem] text-lg tracking-wider"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={14}
              placeholder="98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="label">{t("password")}</label>
          <div className="relative">
            <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
            <input
              className="input !pl-11 !pr-12 text-lg tracking-widest"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-amber-900/50">
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-amber-900/50">{t("loginHint")}</p>
        </div>
        <button className="btn btn-primary w-full py-3.5 text-lg" disabled={busy || !isConfigured}>
          {busy ? (
            <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white" />
          ) : (
            <LogIn size={20} />
          )}
          {t("login")}
        </button>
      </motion.form>
      <div className="mt-auto py-6 text-center">
        <p className="text-xs text-amber-900/40">ஓம் ஸ்ரீ பகவதி அம்மன் துணை</p>
        <DesignerCredit className="mt-3" />
      </div>
    </div>
  );
}
