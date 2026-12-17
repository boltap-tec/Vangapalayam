"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Home,
  Users,
  IndianRupee,
  ReceiptText,
  Landmark,
  HeartHandshake,
  ShieldCheck,
  UserCircle2,
  LogOut,
  Menu,
  Languages,
  Plus,
  BarChart3,
  Megaphone,
  History,
  ScrollText, Settings, BookUser, MessagesSquare, CalendarDays, Flower2, Sparkles } from "lucide-react";
import { useState, useEffect } from "react";
import { useApp } from "./Providers";
import { Avatar } from "./Avatar";
import { canCollect, isStaff, ROLE_LABEL, scopedKulams } from "@/lib/types";
import type { DictKey } from "@/lib/i18n";
import { PasswordPrompt } from "./PasswordPrompt";
import { Ticker } from "./Ticker";
import { NoticeBell, NoticeCenter } from "./Notices";
import { DesignerCredit } from "@/components/DesignerCredit";
import { trackNav } from "@/lib/nav";
import { BackLink } from "./BackLink";
import { AnimIcon, NAV_STYLE, iconVariants } from "./AnimIcon";
import { supabase } from "@/lib/supabase";
import { seenKey } from "@/lib/board";


/** Coloured tile + icon that plays its own animation when the parent link is hovered/tapped. */
function NavIcon({ n, size, light, active }: { n: NavItem; size: number; light?: boolean; active?: boolean }) {
  const s = NAV_STYLE[n.href] ?? { c: "#FDE68A", d: "#B45309" };
  const col = light ? (active ? "#fff" : s.d) : s.c;
  return (
    <span
      className="relative flex shrink-0 items-center justify-center rounded-xl transition-shadow duration-300"
      style={{
        width: size + 16,
        height: size + 16,
        background: light ? (active ? "rgba(255,255,255,.18)" : `${s.d}1A`) : active ? `${s.c}40` : `${s.c}26`,
        boxShadow: active && !light ? `0 0 16px 2px ${s.c}66` : undefined,
        color: col,
        perspective: 200,
      }}
    >
      <AnimIcon href={n.href} origin={n.href === "/reports" ? "bottom" : "center"}>
        <n.icon size={size} />
      </AnimIcon>
    </span>
  );
}

interface NavItem {
  href: string;
  key: DictKey;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  show: boolean;
  badge?: number;
  /** Shorter label for the phone's bottom bar. */
  short?: DictKey;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, t, lang, setLang, signOut, loading, session } = useApp();
  const pathname = usePathname();
  useEffect(() => trackNav(pathname), [pathname]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  // New replies to my questions since I last opened the questions board.
  const [boardNew, setBoardNew] = useState(0);
  const uid = profile?.user_id;
  useEffect(() => {
    if (!uid) return;
    const check = () => {
      const seen = Number(localStorage.getItem(seenKey(uid)) || 0);
      supabase()
        .from("replies")
        .select("id, questions!inner(author)", { count: "exact", head: true })
        .eq("questions.author", uid)
        .neq("author", uid)
        .gt("created_at", new Date(seen).toISOString())
        .then(({ count, error }) => setBoardNew(error ? 0 : count || 0));
    };
    check();
    const reset = () => setBoardNew(0);
    window.addEventListener("vg-board-seen", reset);
    const timer = setInterval(check, 120_000);
    return () => {
      window.removeEventListener("vg-board-seen", reset);
      clearInterval(timer);
    };
  }, [uid]);
  const role = profile?.role ?? "member";
  const staff = isStaff(role);

  const allNav: NavItem[] = [
    { href: "/", key: "home", icon: Home, show: true },
    { href: "/members", key: "members", icon: Users, show: true },
    { href: "/collect", key: "collect", icon: IndianRupee, show: canCollect(role) },
    { href: "/receipts", key: "receipts", icon: ReceiptText, show: staff },
    { href: "/kulams", key: "kulams", icon: Landmark, show: staff },
    { href: "/reports", key: "reports", icon: BarChart3, show: staff },
    { href: "/old-tax", key: "oldTaxBook", icon: History, show: staff },
    { href: "/donations", key: "donations", icon: HeartHandshake, show: role === "super" || role === "admin" || (role === "viewer" && !scopedKulams(profile)) },
    { href: "/questions", key: "questions", short: "questionsShort", icon: MessagesSquare, show: true, badge: boardNew },
    { href: "/contacts", key: "contacts", icon: BookUser, show: true },
    { href: "/calendar", key: "calendar", icon: CalendarDays, show: true },
    { href: "/rasi", key: "rasiPalan", icon: Sparkles, show: true },
    { href: "/life", key: "lifeEvents", icon: Flower2, show: true },
    { href: "/notices", key: "notices", icon: Megaphone, show: role === "super" },
    { href: "/history", key: "history", icon: ScrollText, show: role === "super" },
    { href: "/users", key: "users", icon: ShieldCheck, show: role === "super" },
    { href: "/settings", key: "settings", icon: Settings, show: role === "super" },
    { href: "/me", key: "myProfile", icon: UserCircle2, show: true },
  ];
  const nav = allNav.filter((n) => n.show);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <motion.img
          src="/icon.svg"
          alt=""
          className="h-20 w-20"
          animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ repeat: Infinity, duration: 1.6 }}
        />
      </div>
    );
  }

  const bottom = staff
    ? nav.filter((n) => ["/", "/members", "/receipts"].includes(n.href))
    : nav.filter((n) => !["/calendar", "/life", "/rasi"].includes(n.href)); // members reach these from the home-page cards

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen md:flex">
      {/* Sidebar (desktop) */}
      <aside className="no-print sticky top-0 hidden h-screen w-72 shrink-0 flex-col temple-gradient text-white md:flex">
        <Brand />
        <nav className="mt-2 flex-1 space-y-1 overflow-y-auto px-3">
          {nav.map((n, i) => {
            const active = isActive(n.href);
            return (
              <motion.div
                key={n.href}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.04 * i, type: "spring", damping: 22, stiffness: 260 }}
              >
                <Link href={n.href} className="relative block">
                  {active && (
                    <motion.span
                      layoutId="side-active"
                      className="absolute inset-0 rounded-2xl bg-white/15 ring-1 ring-gold-300/40"
                      transition={{ type: "spring", damping: 28, stiffness: 320 }}
                    />
                  )}
                  <motion.span
                    initial="rest"
                    animate="rest"
                    whileHover="hover"
                    whileTap="hover"
                    data-anim-parent=""
                    className={`relative flex items-center gap-3 rounded-2xl px-3 py-2 font-semibold transition-colors hover:bg-white/5 ${active ? "text-gold-300" : "text-white/85 hover:text-white"}`}
                  >
                    <NavIcon n={n} size={19} active={active} />
                    {t(n.key)}
                    {!!n.badge && <span className="ml-auto rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">{n.badge}</span>}
                  </motion.span>
                </Link>
              </motion.div>
            );
          })}
        </nav>
        <div className="m-3 rounded-2xl bg-black/20 p-3">
          <div className="flex items-center gap-3">
            <Avatar name={profile?.display_name || profile?.phone} path={profile?.photo_path} size={44} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{profile?.display_name || profile?.phone}</div>
              <div className="text-xs text-gold-300">{ROLE_LABEL[role][lang]}</div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setLang(lang === "ta" ? "en" : "ta")} className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-white/10 py-2 text-sm hover:bg-white/20">
              <Languages size={16} /> {lang === "ta" ? "English" : "தமிழ்"}
            </button>
            <button onClick={signOut} className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-white/10 py-2 text-sm hover:bg-white/20">
              <LogOut size={16} /> {t("logout")}
            </button>
          </div>
        </div>
      </aside>

      <div className="app-column min-w-0 flex-1">
        {/* Top bar (mobile) */}
        <header className="no-print sticky top-0 z-40 temple-gradient text-white shadow-lg md:hidden">
          <div className="flex items-center justify-between px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.svg" alt="" className="h-9 w-9 rounded-xl ring-1 ring-gold-300/50" />
              <div>
                <div className="font-display text-lg font-extrabold leading-tight gold-text">{t("appName")}</div>
                <div className="text-[11px] text-white/70">{t("templeSub")}</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setLang(lang === "ta" ? "en" : "ta")} className="rounded-full p-2 hover:bg-white/10" aria-label="language">
                <Languages size={20} />
              </button>
              <NoticeBell open={noticesOpen} onOpen={() => setNoticesOpen(true)} />
              <Link href="/me" aria-label="profile">
                <Avatar name={profile?.display_name || profile?.phone} path={profile?.photo_path} size={36} />
              </Link>
            </div>
          </div>
          <Ticker onClick={() => setNoticesOpen(true)} />
        </header>

        {/* Desktop top bar: ticker + bell */}
        <div className="no-print sticky top-0 z-40 hidden items-center gap-2 border-b border-amber-200/60 bg-cream/90 pr-4 backdrop-blur md:flex">
          <div className="min-w-0 flex-1">
            <Ticker variant="light" onClick={() => setNoticesOpen(true)} />
          </div>
          <NoticeBell light open={noticesOpen} onOpen={() => setNoticesOpen(true)} />
        </div>

        <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 md:px-8 md:pb-10 md:pt-8">
          {/* Fade the new page in only. An exit animation ("wait" mode) held every page
              blank while the old one faded out, and mounted each page twice. */}
          <div key={pathname} className="page-in">
            {/* Back button on every page except home (detail pages have their own). */}
            {pathname !== "/" && !/^\/(members|questions)\/[^/]+$/.test(pathname) && (
              <BackLink href="/" label={t("back")} className="mb-3" />
            )}
            {children}
          </div>
          <DesignerCredit className="mt-10" />
        </main>

        {/* Bottom nav (mobile) */}
        <nav className="no-print safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-amber-200/70 bg-white/95 backdrop-blur md:hidden">
          <div className="relative flex items-end justify-around px-2 pt-1.5">
            {bottom.slice(0, 2).map((n) => (
              <BottomLink key={n.href} n={n} active={isActive(n.href)} label={t(n.short ?? n.key)} />
            ))}
            {canCollect(role) && (
              <Link href="/collect" className="-mt-7 flex flex-col items-center" aria-label={t("collect")}>
                <motion.span
                  whileTap={{ scale: 0.9 }}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-saffron-500 to-maroon-600 text-white shadow-xl shadow-saffron-500/40 ring-4 ring-white"
                >
                  <Plus size={30} strokeWidth={2.6} />
                </motion.span>
                <span className={`mt-0.5 text-[11px] font-semibold ${isActive("/collect") ? "text-maroon-700" : "text-amber-900/60"}`}>{t("collect")}</span>
              </Link>
            )}
            {bottom.slice(2).map((n) => (
              <BottomLink key={n.href} n={n} active={isActive(n.href)} label={t(n.short ?? n.key)} />
            ))}
            {staff && (
              <button onClick={() => setMoreOpen(true)} className="flex w-16 flex-col items-center py-1.5 text-amber-900/60">
                <span className="relative">
                  <Menu size={22} />
                  {nav.some((n) => n.badge && !bottom.includes(n)) && <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
                </span>
                <span className="mt-0.5 text-[11px] font-semibold">More</span>
              </button>
            )}
          </div>
        </nav>

        <AnimatePresence>
          {moreOpen && (
            <motion.div
              className="fixed inset-0 z-50 bg-black/40 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMoreOpen(false)}
            >
              <motion.div
                className="safe-bottom absolute inset-x-0 bottom-0 rounded-t-3xl bg-cream px-3 py-5"
                initial={{ y: 300 }}
                animate={{ y: 0 }}
                exit={{ y: 300 }}
                transition={{ type: "spring", damping: 28, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-amber-200" />
                <div className="grid grid-cols-3 gap-2">
                  {nav.map((n) => (
                    <Link
                      key={n.href}
                      href={n.href}
                      onClick={() => setMoreOpen(false)}
                      data-anim-parent=""
                      className={`flex flex-col items-center gap-2 rounded-2xl px-0.5 py-3.5 text-center text-[12.5px] font-semibold leading-snug ${isActive(n.href) ? "bg-maroon-600 text-white" : "bg-white text-maroon-800 shadow-sm"}`}
                    >
                      <span className="relative">
                        <NavIcon n={n} size={22} light active={isActive(n.href)} />
                        {!!n.badge && <span className="absolute -right-3 -top-2 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{n.badge}</span>}
                      </span>
                      {t(n.key)}
                    </Link>
                  ))}
                  <button onClick={signOut} className="flex flex-col items-center gap-2 rounded-2xl bg-white px-0.5 py-3.5 text-[12.5px] font-semibold leading-snug text-red-700 shadow-sm">
                    <LogOut size={24} />
                    {t("logout")}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <PasswordPrompt />
      <NoticeCenter open={noticesOpen} setOpen={setNoticesOpen} />
    </div>
    </MotionConfig>
  );
}

function BottomLink({ n, active, label }: { n: NavItem; active: boolean; label: string }) {
  return (
    <Link href={n.href} className="relative flex w-16 flex-col items-center py-1.5">
      {active && <motion.span layoutId="bottom-active" className="absolute -top-1.5 h-1 w-8 rounded-full bg-saffron-500" />}
      <motion.span className="relative flex" initial="rest" animate={active ? "hover" : "rest"} whileTap="hover" style={{ color: active ? NAV_STYLE[n.href]?.d : "rgba(120,53,15,.5)" }}>
        <motion.span variants={iconVariants(n.href)} style={{ display: "flex" }}>
          <n.icon size={22} />
        </motion.span>
        {!!n.badge && <span className="absolute -right-2.5 -top-1.5 rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{n.badge}</span>}
      </motion.span>
      <span className={`mt-0.5 text-[11px] font-semibold ${active ? "text-maroon-700" : "text-amber-900/60"}`}>{label}</span>
    </Link>
  );
}

function Brand() {
  const { t } = useApp();
  return (
    <div className="flex items-center gap-3 px-6 pb-4 pt-7">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="h-12 w-12 rounded-2xl shadow-lg ring-1 ring-gold-300/50" />
      <div>
        <div className="font-display text-xl font-extrabold leading-tight gold-text">{t("appName")}</div>
        <div className="text-xs text-white/70">{t("templeSub")}</div>
      </div>
    </div>
  );
}
