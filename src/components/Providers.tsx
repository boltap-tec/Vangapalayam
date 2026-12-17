"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { logLogin } from "@/lib/login-log";
import { loadMsgTemplates } from "@/lib/data";
import { supabase, isConfigured } from "@/lib/supabase";
import type { Profile } from "@/lib/types";
import { translate, type DictKey, type Lang } from "@/lib/i18n";

interface AppCtx {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: DictKey) => string;
  toast: (msg: string, kind?: "ok" | "error") => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside Providers");
  return c;
}

const PUBLIC_ROUTES = ["/login"];

export function Providers({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>("ta");
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: "ok" | "error" }[]>([]);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const saved = localStorage.getItem("lang");
    if (saved === "en" || saved === "ta") setLangState(saved);
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem("lang", l);
  }, []);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setProfile(null);
      return;
    }
    const { data } = await supabase().from("profiles").select("*").eq("user_id", uid).maybeSingle();
    const p = (data as Profile) ?? null;
    if (p && !p.photo_path) {
      // Login photo = the photo on the person's own member record
      const { data: m } = await supabase()
        .from("members")
        .select("photo_path")
        .eq("phone", p.phone)
        .not("photo_path", "is", null)
        .order("ref_number")
        .limit(1)
        .maybeSingle();
      if (m?.photo_path) p.photo_path = m.photo_path;
    }
    if (p) loadMsgTemplates(); // message wording set on /settings
    setProfile(p);
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      return;
    }
    const sb = supabase();
    sb.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      setLoading(false);
      // Already signed in from before (no login page): record the app being opened.
      if (data.session) void logLogin("open");
    });
    let lastUid: string | undefined;
    sb.auth.getSession().then(({ data }) => (lastUid = data.session?.user.id));
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // INITIAL_SESSION is already handled by getSession above, and token refreshes keep
      // the same user: reloading the profile then made every page fetch its data again.
      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
      if (event !== "USER_UPDATED" && s?.user.id === lastUid) return;
      lastUid = s?.user.id;
      loadProfile(s?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  useEffect(() => {
    if (loading) return;
    const isPublic = PUBLIC_ROUTES.includes(pathname);
    if (!session && !isPublic) router.replace("/login");
    if (session && isPublic) router.replace("/");
  }, [loading, session, pathname, router]);

  const toast = useCallback((msg: string, kind: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const value = useMemo<AppCtx>(
    () => ({
      session,
      profile,
      loading,
      refreshProfile: () => loadProfile(session?.user.id),
      signOut: async () => {
        await supabase().auth.signOut();
        setProfile(null);
        router.replace("/login");
      },
      lang,
      setLang,
      t: (k) => translate(lang, k),
      toast,
    }),
    [session, profile, loading, loadProfile, lang, setLang, toast, router]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              className={`pointer-events-auto flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold shadow-xl ${
                t.kind === "ok" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
              }`}
            >
              {t.kind === "ok" ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
