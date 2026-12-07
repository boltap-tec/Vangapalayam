"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Banknote, CalendarDays, CreditCard, Landmark, QrCode, Sun } from "lucide-react";
import { useApp } from "@/components/Providers";
import { CallButton } from "@/components/CallButton";
import { MyTax } from "@/components/MyTax";
import { Bar, CountUp, PageHeader, ProgressRing, Skeleton, fadeUp, stagger } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { supabase } from "@/lib/supabase";
import { fetchAll } from "@/lib/data";
import { fmtDate, pct, rupees, todayISO } from "@/lib/format";
import { isStaff, type KulamSummary, type PaymentDetail } from "@/lib/types";

export default function HomePage() {
  const { profile, t } = useApp();
  if (!profile) return <Skeleton className="h-64" />;
  if (!isStaff(profile.role)) {
    return (
      <>
        <PageHeader title={t("myTax")} subtitle={`${t("welcome")} 🙏`} />
        <MyTax />
      </>
    );
  }
  return <Dashboard />;
}

function Dashboard() {
  const { t, profile } = useApp();
  const [kulams, setKulams] = useState<KulamSummary[] | null>(null);
  const [recent, setRecent] = useState<(PaymentDetail & { member_photo?: string | null })[]>([]);
  const [modes, setModes] = useState<Record<string, number>>({});
  const [today, setToday] = useState(0);
  const [week, setWeek] = useState(0);

  useEffect(() => {
    const sb = supabase();
    sb.from("kulam_summary").select("*").order("sort_order").then(({ data }) => setKulams((data || []) as KulamSummary[]));
    sb.from("payment_details")
      .select("*")
      .order("created_at", { ascending: false })
      .order("receipt_no", { ascending: false })
      .limit(8)
      .then(({ data }) => setRecent((data || []) as PaymentDetail[]));
    fetchAll<{ amount: number; mode: string; paid_on: string }>((a, b) =>
      sb.from("payment_details").select("amount,mode,paid_on").range(a, b)
    ).then((rows) => {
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
    });
  }, []);

  const totals = (kulams || []).reduce(
    (a, k) => ({
      old: a.old + Number(k.old_tax),
      new_: a.new_ + Number(k.new_tax),
      tax: a.tax + Number(k.old_tax) + Number(k.new_tax),
      paid: a.paid + Number(k.paid_tax),
      pending: a.pending + Number(k.pending_tax),
      members: a.members + Number(k.members),
    }),
    { old: 0, new_: 0, tax: 0, paid: 0, pending: 0, members: 0 }
  );
  const p = pct(totals.paid, totals.tax);

  return (
    <div className="space-y-6">
      <PageHeader title={`${t("welcome")}, ${profile?.display_name || ""} 🙏`} subtitle={new Date().toLocaleDateString("ta-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />

      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="temple-gradient relative overflow-hidden rounded-3xl p-6 text-white shadow-xl md:p-8"
      >
        <motion.div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-20"
          style={{ background: "repeating-conic-gradient(rgba(252,211,77,0.7) 0deg 6deg, transparent 6deg 18deg)" }}
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 80, ease: "linear" }}
        />
        <div className="relative flex flex-col items-center gap-6 sm:flex-row">
          <ProgressRing value={p} size={140} label={t("collected")} />
          <div className="grid flex-1 grid-cols-2 gap-3 self-stretch">
            <HeroStat label={t("oldTax")} value={totals.old} />
            <HeroStat label={t("newTax")} value={totals.new_} />
            <HeroStat label={t("totalTax")} value={totals.tax} />
            <HeroStat label={t("paid")} value={totals.paid} />
            <HeroStat label={t("pending")} value={totals.pending} gold />
            <div className="rounded-2xl bg-white/10 p-3">
              <div className="text-xs text-white/70">{t("members")}</div>
              <div className="font-display text-2xl font-extrabold">{totals.members}</div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Quick stats */}
      <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <MiniStat icon={<Sun size={18} />} label={t("today")} value={today} tone="from-gold-300 to-saffron-400" />
        <MiniStat icon={<CalendarDays size={18} />} label={t("thisWeek")} value={week} tone="from-saffron-300 to-saffron-500" />
        <MiniStat icon={<Banknote size={18} />} label="Cash" value={modes.Cash || 0} tone="from-emerald-300 to-emerald-500" />
        <MiniStat icon={<CreditCard size={18} />} label="Account" value={modes.Account || 0} tone="from-sky-300 to-sky-500" />
        <MiniStat icon={<QrCode size={18} />} label="UPI" value={modes.UPI || 0} tone="from-violet-300 to-violet-500" />
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Kulam progress */}
        <section className="card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-maroon-800">
              <Landmark size={20} className="text-saffron-600" /> {t("kulams")}
            </h2>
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
                .sort((a, b) => pct(Number(b.paid_tax), Number(b.old_tax) + Number(b.new_tax)) - pct(Number(a.paid_tax), Number(a.old_tax) + Number(a.new_tax)))
                .map((k) => {
                  const kp = pct(Number(k.paid_tax), Number(k.old_tax) + Number(k.new_tax));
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
        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-maroon-800">{t("recentReceipts")}</h2>
            <Link href="/receipts" className="flex items-center gap-1 text-sm font-semibold text-saffron-600">
              {t("all")} <ArrowRight size={16} />
            </Link>
          </div>
          <motion.ul variants={stagger} initial="hidden" animate="show" className="space-y-2">
            {recent.map((r) => (
              <motion.li key={r.id} variants={fadeUp} className="flex items-center gap-2">
                <Link href={`/members/${r.member_id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 transition hover:bg-amber-50">
                  <Avatar name={r.member_name} size={42} ring={false} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-maroon-900">{r.member_name}</div>
                    <div className="truncate text-xs text-amber-900/55">#{r.receipt_no} · {fmtDate(r.paid_on)} · {r.kulam_name}</div>
                  </div>
                  <div className="font-display font-extrabold text-emerald-700">{rupees(r.amount)}</div>
                </Link>
                <CallButton phone={r.member_phone} name={r.member_name} size={36} />
              </motion.li>
            ))}
          </motion.ul>
        </section>
      </div>
    </div>
  );
}

function HeroStat({ label, value, gold }: { label: string; value: number; gold?: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ${gold ? "bg-gold-400 text-maroon-900" : "bg-white/10"}`}>
      <div className={`text-xs ${gold ? "text-maroon-800" : "text-white/70"}`}>{label}</div>
      <div className="font-display text-xl font-extrabold md:text-2xl">
        <CountUp value={value} />
      </div>
    </div>
  );
}

function MiniStat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone: string }) {
  return (
    <motion.div variants={fadeUp} whileHover={{ y: -3 }} className="card p-4">
      <div className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${tone} text-white shadow`}>{icon}</div>
      <div className="text-xs text-amber-900/60">{label}</div>
      <div className="font-display text-lg font-extrabold text-maroon-900">
        <CountUp value={value} />
      </div>
    </motion.div>
  );
}
