"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Banknote, CalendarDays, CreditCard, History, Landmark, QrCode, Sun } from "lucide-react";
import { AnimIcon, NAV_STYLE, hoverParent, type AnimName } from "@/components/AnimIcon";
import { useApp } from "@/components/Providers";
import { AvatarCall } from "@/components/CallButton";
import { MyTax } from "@/components/MyTax";
import { KumbaCard } from "@/components/KumbaCard";
import { Secret, SecretNote, useFinanceAccess } from "@/components/FinanceGate";
import { TodayPanchang } from "@/components/Panchang";
import { Bar, CountUp, PageHeader, ProgressRing, Skeleton, fadeUp, stagger } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { fetchAll } from "@/lib/data";
import { fmtDate, pct, rupees, todayISO } from "@/lib/format";
import { isStaff, scopedKulams, type KulamSummary, type PaymentDetail } from "@/lib/types";

export default function HomePage() {
  const { profile, t } = useApp();
  if (!profile) return <Skeleton className="h-64" />;
  if (!isStaff(profile.role)) {
    return (
      <>
        <PageHeader title={t("myTax")} subtitle={`${t("welcome")} 🙏`} />
        <TodayPanchang />
        <KumbaCard />
        <MyTax />
      </>
    );
  }
  return <Dashboard />;
}

function Dashboard() {
  const { t, profile } = useApp();
  const canSee = useFinanceAccess();
  const [kulams, setKulams] = useState<KulamSummary[] | null>(null);
  const [recent, setRecent] = useState<(PaymentDetail & { member_photo?: string | null })[]>([]);
  const [modes, setModes] = useState<Record<string, number>>({});
  const [today, setToday] = useState(0);
  const [week, setWeek] = useState(0);

  useEffect(() => {
    const sb = supabase();
    const scope = scopedKulams(profile);
    sb.from("kulam_summary").select("*").order("sort_order").then(({ data }) => setKulams(((data || []) as KulamSummary[]).filter((k) => !scope || scope.includes(k.id))));
    sb.from("payment_details")
      .select("*")
      .order("created_at", { ascending: false })
      .order("receipt_no", { ascending: false })
      .limit(8)
      .then(({ data }) => setRecent((data || []) as PaymentDetail[]));
    // Totals worked out in the database (supabase/fast-totals.sql). Until that SQL is
    // run, fall back to adding up every payment here.
    Promise.resolve(sb.rpc("dashboard_totals")).then(({ data, error }) => {
      if (!error && data) {
        const t = data as { today: number; week: number; modes: Record<string, number> };
        setModes({ Cash: Number(t.modes.Cash), Account: Number(t.modes.Account), UPI: Number(t.modes.UPI) });
        setToday(Number(t.today));
        setWeek(Number(t.week));
        return;
      }
      fetchAll<{ amount: number; mode: string; paid_on: string }>((a, b) =>
        sb.from("payment_details").select("amount,mode,paid_on").range(a, b)
      ).then(addUp);
    });
    function addUp(rows: { amount: number; mode: string; paid_on: string }[]) {
      const m: Record<string, number> = { Cash: 0, Account: 0, UPI: 0 };
      const td = todayISO();
      const d = new Date();
      d.setDate(d.getDate() - 6);
      const wk = d.toISOString().slice(0, 10);
      let tSum = 0,
        wSum = 0;
      for (const r of rows) {
        m[r.mode] = (m[r.mode] || 0) + Number(r.amount);
        if (r.paid_on === td) tSum += Number(r.amount);
        if (r.paid_on >= wk && r.paid_on <= td) wSum += Number(r.amount);
      }
      setModes(m);
      setToday(tSum);
      setWeek(wSum);
    }
  }, []);

  const totals = (kulams || []).reduce(
    (a, k) => ({
      tax: a.tax + Number(k.new_tax),
      paid: a.paid + Number(k.new_paid),
      pending: a.pending + Number(k.new_pending),
      old: a.old + Number(k.old_tax),
      oldPaid: a.oldPaid + Number(k.old_paid),
      oldPending: a.oldPending + Number(k.old_pending),
      members: a.members + Number(k.members),
    }),
    { tax: 0, paid: 0, pending: 0, old: 0, oldPaid: 0, oldPending: 0, members: 0 }
  );
  const p = pct(totals.paid, totals.tax);
  const op = pct(totals.oldPaid, totals.old);

  return (
    <div className="space-y-6">
      <PageHeader title={`${t("welcome")}, ${profile?.display_name || ""} 🙏`} subtitle={new Date().toLocaleDateString("ta-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />

      <TodayPanchang className="" />

      <KumbaCard className="" />

      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="temple-gradient relative overflow-hidden rounded-3xl p-4 text-white shadow-xl sm:p-6 md:p-8"
      >
        <motion.div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-20"
          style={{ background: "repeating-conic-gradient(rgba(252,211,77,0.7) 0deg 6deg, transparent 6deg 18deg)" }}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 80, ease: "linear" }}
        />
        <div className="relative flex flex-col items-center gap-6 sm:flex-row">
          <ProgressRing value={p} size={140} label={t("collected")} />
          <div className="grid w-full flex-1 grid-cols-2 gap-2.5 self-stretch sm:gap-3">
            <HeroStat label={"🪔 " + t("newTax")} value={totals.tax} show={canSee} />
            <HeroStat label={t("paid")} value={totals.paid} show={canSee} />
            <HeroStat label={t("pending")} value={totals.pending} gold show={canSee} />
            <div className="rounded-2xl bg-white/10 p-3">
              <div className="text-xs text-white/70">{t("members")}</div>
              <div className="font-display text-2xl font-extrabold">{totals.members}</div>
            </div>
          </div>
        </div>
        <div className="relative">
          <SecretNote allowed={canSee} />
        </div>
      </motion.div>

      {/* Old tax: a separate ledger, never added into the new-tax figures */}
      {totals.old > 0 && (
        <Link href="/old-tax" className="block">
          <motion.div
            {...hoverParent}
            initial={{ opacity: 0, y: 10 }}
            variants={{ rest: { opacity: 1, y: 0 }, hover: { opacity: 1, y: -2 } }}
            className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 p-4 transition sm:p-5 hover:shadow-lg sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-3 sm:w-56">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow" style={{ background: `linear-gradient(135deg, ${NAV_STYLE["/old-tax"].c}, ${NAV_STYLE["/old-tax"].d})` }}>
                <AnimIcon href="/old-tax"><History size={24} /></AnimIcon>
              </span>
              <div>
                <div className="font-display text-lg font-bold text-amber-900">{t("oldTaxBook")}</div>
                <div className="text-xs text-amber-800/70">{op}% {t("collected")}</div>
              </div>
            </div>
            <div className="grid flex-1 grid-cols-3 gap-1.5 text-center sm:gap-2">
              <OldStat label={t("oldTax")} value={totals.old} show={canSee} />
              <OldStat label={t("paid")} value={totals.oldPaid} show={canSee} />
              <OldStat label={t("pending")} value={totals.oldPending} strong show={canSee} />
            </div>
            <AnimIcon anim="swipe"><ArrowRight className="hidden text-amber-700 sm:block" /></AnimIcon>
          </motion.div>
        </Link>
      )}

      {/* Quick stats */}
      <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <MiniStat anim="spin" icon={<Sun size={18} />} label={t("today")} value={today} show={canSee} tone="from-gold-300 to-saffron-400" />
        <MiniStat anim="shake" icon={<CalendarDays size={18} />} label={t("thisWeek")} value={week} show={canSee} tone="from-saffron-300 to-saffron-500" />
        <MiniStat anim="flip" icon={<Banknote size={18} />} label="Cash" value={modes.Cash || 0} show={canSee} tone="from-emerald-300 to-emerald-500" />
        <MiniStat anim="slide" icon={<CreditCard size={18} />} label="Account" value={modes.Account || 0} show={canSee} tone="from-sky-300 to-sky-500" />
        <MiniStat anim="pop" icon={<QrCode size={18} />} label="UPI" value={modes.UPI || 0} show={canSee} tone="from-violet-300 to-violet-500" />
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Kulam progress */}
        <section className="card p-4 sm:p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <motion.h2 {...hoverParent} className="flex items-center gap-2 font-display text-xl font-bold text-maroon-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: `${NAV_STYLE["/kulams"].d}1A`, color: NAV_STYLE["/kulams"].d }}>
                <AnimIcon href="/kulams"><Landmark size={18} /></AnimIcon>
              </span>
              {t("kulams")}
            </motion.h2>
            <Link href="/kulams" className="flex items-center gap-1 text-sm font-semibold text-saffron-600">
              {t("all")} <ArrowRight size={16} />
            </Link>
          </div>
          {!kulams ? (
            <div className="space-y-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
          ) : (
            <motion.ul variants={stagger} initial="hidden" animate="show" className="space-y-3.5">
              {kulams
                .slice()
                .sort((a, b) => pct(Number(b.new_paid), Number(b.new_tax)) - pct(Number(a.new_paid), Number(a.new_tax)))
                .map((k) => {
                  const kp = pct(Number(k.new_paid), Number(k.new_tax));
                  return (
                    <motion.li key={k.id} variants={fadeUp}>
                      <Link href={`/members?kulam=${k.id}`} className="block">
                        <div className="mb-1 flex items-center justify-between text-sm">
                          <span className="font-semibold text-maroon-900">{k.name} <span className="text-xs font-normal text-amber-900/50">({k.members})</span></span>
                          <span className="font-bold text-maroon-700">{kp}%</span>
                        </div>
                        <Bar value={kp} />
                      </Link>
                    </motion.li>
                  );
                })}
            </motion.ul>
          )}
        </section>

        {/* Recent receipts */}
        <section className="card p-3 sm:p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-maroon-800">{t("recentReceipts")}</h2>
            <Link href="/receipts" className="flex items-center gap-1 text-sm font-semibold text-saffron-600">
              {t("all")} <ArrowRight size={16} />
            </Link>
          </div>
          <motion.ul variants={stagger} initial="hidden" animate="show" className="space-y-2">
            {recent.map((r) => (
              <motion.li key={r.id} variants={fadeUp} className="flex items-center gap-1 pl-1">
                <AvatarCall name={r.member_name} phone={r.member_phone} size={42} ring={false} href={`/members/${r.member_id}`} />
                <Link href={`/members/${r.member_id}`} className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl p-2 pl-2.5 transition hover:bg-amber-50">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-maroon-900">{r.member_name}</div>
                    <div className="truncate text-xs text-amber-900/55">#{r.receipt_no} · {fmtDate(r.paid_on)} · {r.kulam_name}</div>
                  </div>
                  <div className="money shrink-0 font-display font-extrabold text-emerald-700">{rupees(r.amount)}</div>
                </Link>
              </motion.li>
            ))}
          </motion.ul>
        </section>
      </div>
    </div>
  );
}

function OldStat({ label, value, strong, show }: { label: string; value: number; strong?: boolean; show: boolean | null }) {
  return (
    <div className={`rounded-2xl px-1.5 py-2.5 sm:p-2.5 ${strong ? "bg-amber-300/70" : "bg-white/70"}`}>
      <div className="text-[11px] leading-tight text-amber-900/70">{label}</div>
      <div className="money font-display text-[13px] font-extrabold text-amber-950 sm:text-lg">
        <Secret allowed={show} dark>
          <CountUp value={value} />
        </Secret>
      </div>
    </div>
  );
}

function HeroStat({ label, value, gold, show }: { label: string; value: number; gold?: boolean; show: boolean | null }) {
  return (
    <div className={`rounded-2xl p-3 ${gold ? "bg-gold-400 text-maroon-900" : "bg-white/10"}`}>
      <div className={`text-xs ${gold ? "text-maroon-800" : "text-white/70"}`}>{label}</div>
      <div className="money font-display text-base font-extrabold sm:text-xl md:text-2xl">
        <Secret allowed={show} dark={gold}>
          <CountUp value={value} />
        </Secret>
      </div>
    </div>
  );
}

function MiniStat({ icon, label, value, tone, anim, show }: { icon: React.ReactNode; label: string; value: number; tone: string; anim: AnimName; show: boolean | null }) {
  // fadeUp handles the entrance; the inner wrapper owns hover so the two don't fight.
  return (
    <motion.div variants={fadeUp} className="card p-0">
      <motion.div {...hoverParent} variants={{ rest: { y: 0 }, hover: { y: -3 } }} className="p-4" style={{ perspective: 200 }}>
        <div className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${tone} text-white shadow`}>
          <AnimIcon anim={anim}>{icon}</AnimIcon>
        </div>
        <div className="text-xs text-amber-900/60">{label}</div>
        <div className="money font-display text-base font-extrabold text-maroon-900 sm:text-lg">
          <Secret allowed={show} dark>
            <CountUp value={value} />
          </Secret>
        </div>
      </motion.div>
    </motion.div>
  );
}
