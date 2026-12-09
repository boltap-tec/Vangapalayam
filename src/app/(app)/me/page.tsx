"use client";

import { useRef, useState } from "react";
import { Bell, BellOff, Camera, DatabaseBackup, Languages, LogOut } from "lucide-react";
import { downloadBackup } from "@/lib/data";
import { motion } from "framer-motion";
import { useApp } from "@/components/Providers";
import { Avatar } from "@/components/Avatar";
import { MyTax } from "@/components/MyTax";
import { ChangePasswordForm } from "@/components/PasswordPrompt";
import { PageHeader } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { ROLE_LABEL, canCollect } from "@/lib/types";
import { playBell, primeAudio, setSoundOn, soundOn } from "@/lib/sound";

async function squareJpeg(file: File, size = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.85));
}

function SoundSection() {
  const { t } = useApp();
  // Rendered only after login (client side), so localStorage is available.
  const [on, setOn] = useState(soundOn);
  function toggle() {
    const next = !on;
    setSoundOn(next);
    setOn(next);
    if (next) {
      primeAudio();
      playBell();
    }
  }
  return (
    <section className="card flex items-center gap-4 p-5">
      <motion.span
        key={String(on)}
        initial={{ rotate: 0 }}
        animate={on ? { rotate: [0, -18, 14, -8, 0] } : { rotate: 0 }}
        transition={{ duration: 0.7 }}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow ${on ? "bg-gradient-to-br from-gold-400 to-saffron-600" : "bg-gray-400"}`}
      >
        {on ? <Bell size={22} /> : <BellOff size={22} />}
      </motion.span>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-lg font-bold text-maroon-800">{t("soundTitle")}</h2>
        <p className="text-xs text-amber-900/60">{t("soundNote")}</p>
        {on && (
          <button onClick={() => { primeAudio(); playBell(); }} className="mt-1 text-xs font-bold text-saffron-600 underline">
            🔔 {t("soundTest")}
          </button>
        )}
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label={t("soundTitle")}
        onClick={toggle}
        className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-emerald-500" : "bg-gray-300"}`}
      >
        <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 30 }} className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow ${on ? "right-1" : "left-1"}`} />
      </button>
    </section>
  );
}

function BackupSection() {
  const { t, toast } = useApp();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await downloadBackup();
      toast(t("backupDone"));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card p-5">
      <h2 className="mb-1 font-display text-lg font-bold text-maroon-800">💾 {t("backup")}</h2>
      <p className="mb-3 text-sm text-amber-900/60">{t("backupNote")}</p>
      <button onClick={run} disabled={busy} className="btn btn-primary">
        <DatabaseBackup size={18} /> {busy ? t("loading") : t("downloadBackup")}
      </button>
    </section>
  );
}

export default function MePage() {
  const { t, profile, lang, setLang, signOut, refreshProfile, toast } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;

  async function upload(f: File) {
    setBusy(true);
    try {
      const path = `users/${profile!.user_id}/photo-${Date.now()}.jpg`;
      const sb = supabase();
      const { error } = await sb.storage.from("photos").upload(path, await squareJpeg(f), { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      const { error: e2 } = await sb.from("profiles").update({ photo_path: path }).eq("user_id", profile!.user_id);
      if (e2) throw e2;
      await refreshProfile();
      toast(t("saved"));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("myProfile")} />
      <div className="card flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
        <div className="relative">
          <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
            <Avatar name={profile.display_name || profile.phone} path={profile.photo_path} size={104} />
          </motion.div>
          <button onClick={() => input.current?.click()} disabled={busy} className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-gold-400 text-maroon-900 shadow ring-4 ring-white" aria-label={t("changePhoto")}>
            <Camera size={16} />
          </button>
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </div>
        <div className="flex-1">
          <div className="font-display text-2xl font-extrabold text-maroon-900">{profile.display_name || profile.phone}</div>
          <div className="text-amber-900/60">📞 {profile.phone}</div>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${ROLE_LABEL[profile.role].color}`}>{ROLE_LABEL[profile.role][lang]}</span>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setLang(lang === "ta" ? "en" : "ta")} className="btn btn-ghost !py-2 text-sm">
            <Languages size={16} /> {lang === "ta" ? "English" : "தமிழ்"}
          </button>
          <button onClick={signOut} className="btn btn-danger !py-2 text-sm">
            <LogOut size={16} /> {t("logout")}
          </button>
        </div>
      </div>

      {canCollect(profile.role) && <SoundSection />}

      <section className="card p-5">
        <h2 className="mb-3 font-display text-lg font-bold text-maroon-800">{t("changePassword")}</h2>
        <ChangePasswordForm />
      </section>

      {profile.role === "super" && <BackupSection />}

      <section>
        <h2 className="mb-3 font-display text-xl font-bold text-maroon-800">{t("myTax")}</h2>
        <MyTax />
      </section>
    </div>
  );
}
