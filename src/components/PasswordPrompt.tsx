"use client";

import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { useApp } from "./Providers";
import { Modal } from "./ui";
import { supabase } from "@/lib/supabase";
import { toSecret } from "@/lib/auth-utils";

export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const { t, toast, profile, refreshProfile } = useApp();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 4) return toast("குறைந்தது 4 எழுத்துகள் / At least 4 characters", "error");
    if (pw !== pw2) return toast("கடவுச்சொற்கள் பொருந்தவில்லை / Passwords do not match", "error");
    setBusy(true);
    const sb = supabase();
    const { error } = await sb.auth.updateUser({ password: toSecret(pw) });
    if (!error && profile) {
      await sb.from("profiles").update({ must_change_password: false }).eq("user_id", profile.user_id);
      await refreshProfile();
    }
    setBusy(false);
    if (error) return toast(error.message, "error");
    toast(t("saved"));
    setPw("");
    setPw2("");
    onDone?.();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label">{t("newPassword")}</label>
        <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
      </div>
      <div>
        <label className="label">{t("confirmPassword")}</label>
        <input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
      </div>
      <button className="btn btn-primary w-full" disabled={busy}>
        <KeyRound size={18} /> {t("changePassword")}
      </button>
    </form>
  );
}

export function PasswordPrompt() {
  const { profile, t } = useApp();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (profile?.must_change_password && !sessionStorage.getItem("pw-later")) setOpen(true);
  }, [profile?.must_change_password]);

  const later = () => {
    sessionStorage.setItem("pw-later", "1");
    setOpen(false);
  };

  return (
    <Modal open={open} onClose={later} title={t("changePassword")}>
      <p className="mb-4 rounded-xl bg-saffron-50 p-3 text-sm text-maroon-800">{t("mustChange")}</p>
      <ChangePasswordForm onDone={() => setOpen(false)} />
      <button onClick={later} className="mt-3 w-full py-2 text-sm font-semibold text-amber-900/60">
        {t("skipForNow")}
      </button>
    </Modal>
  );
}
