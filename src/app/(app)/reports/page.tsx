"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { TrendingUp, Hourglass, History, UserX, BadgeIndianRupee, Users2, Ban, CheckCircle2, Wallet } from "lucide-react";
import { AnimIcon, NAV_STYLE, hoverParent, type AnimName } from "@/components/AnimIcon";

/** Gradient colours (light → deep) for each tile / section icon. */
const TONE = {
  gold: ["#FDE047", "#EA580C"],
  cyan: [NAV_STYLE["/reports"].c, NAV_STYLE["/reports"].d],
  sky: [NAV_STYLE["/members"].c, NAV_STYLE["/members"].d],
  amber: ["#FCD34D", "#B45309"],
  indigo: [NAV_STYLE["/old-tax"].c, NAV_STYLE["/old-tax"].d],
  red: ["#FCA5A5", "#DC2626"],
  emerald: ["#6EE7B7", "#047857"],
} as const;
type Tone = keyof typeof TONE;
const grad = (t: Tone) => `linear-gradient(135deg, ${TONE[t][0]}, ${TONE[t][1]})`;
import { useApp } from "@/components/Providers";
import { Secret, SecretNote, useFinanceAccess } from "@/components/FinanceGate";
import { ExportButtons } from "@/components/ExportButtons";
import { AvatarCall } from "@/components/CallButton";
import { CountUp, ListSkeleton, PageHeader } from "@/components/ui";
import { SegmentBar, STATUS_COLORS } from "@/components/charts";
import { exportFile, exportName, type ExportKind, loadReportMembers, reportTotals, type ReportTotals } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { fmtDate, pct, rupees, todayISO } from "@/lib/format";
import { isStaff, type Kulam, type MemberSummary } from "@/lib/types";

const MODES = ["Cash", "Account", "UPI"];
const MONTHS_TA = ["ஜன", "பிப்", "மார்", "ஏப்", "மே", "ஜூன்", "ஜூலை", "ஆக", "செப்", "அக்", "நவ", "டிச"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthsAgoISO(n: number) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

// Loaded data stays in memory while the app is open, so coming back to Reports, or to a
// date range already viewed, shows at once; fresh data loads behind it.
const cache: { members?: MemberSummary[]; kulams?: Kulam[]; totals: Map<string, ReportTotals> } = { totals: new Map() };

export default function ReportsPage() {
  const { t, lang, profile } = useApp();
  const canSee = useFinanceAccess();
  const router = useRouter();
  const [members, setMembers] = useState<MemberSummary[] | null>(cache.members ?? null);
  const [kulams, setKulams] = useState<Kulam[]>(cache.kulams ?? []);
  const [from, setFrom] = useState(monthsAgoISO(11));
  const [to, setTo] = useState(todayISO());
  const [kulamId, setKulamId] = useState<number | "">("");
  const totKey = `${from}|${to}|${kulamId}`;
  const [loadedTot, setLoadedTot] = useState<{ key: string; t: ReportTotals } | null>(null);
  // Totals for this range (cached, or just loaded); while a new range loads, keep the last one.
  const tot = (loadedTot?.key === totKey ? loadedTot.t : cache.totals.get(totKey) ?? loadedTot?.t) ?? null;

  useEffect(() => {
    if (profile && !isStaff(profile.role)) router.replace("/");
  }, [profile, router]);

  useEffect(() => {
    loadReportMembers().then((m) => {
      cache.members = m;
      setMembers(m);
    });
    supabase()
      .from("kulams")
      .select("*")
      .order("sort_order")
      .then(({ data }) => {
        cache.kulams = (data || []) as Kulam[];
        setKulams(cache.kulams);
      });
  }, []);

  // Collection totals for the chosen range, added up in the database.
  useEffect(() => {
    let on = true;
    reportTotals(from, to, kulamId || null).then((x) => {
      cache.totals.set(totKey, x);
      if (on) setLoadedTot({ key: totKey, t: x });
    });
    return () => {
      on = false;
    };
  }, [totKey, from, to, kulamId]);

  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);

  const r = useMemo(() => {
    if (!members || !tot) return null;
    const ms = members.filter((m) => !kulamId || m.kulam_id === kulamId);

    // Collection in range
    const total = tot.total;
    const receipts = tot.receipts;
    const modes: Record<string, number> = { ...tot.modes };
    const payers = tot.payers;

    // Monthly buckets across the range
    const monthly: { key: string; label: string; parts: Record<string, number> }[] = [];
    const start = new Date((from || tot.first || todayISO()).slice(0, 7) + "-01T00:00:00");
    const end = new Date((to || todayISO()).slice(0, 7) + "-01T00:00:00");
    for (const d = new Date(start); d <= end && monthly.length < 60; d.setMonth(d.getMonth() + 1)) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const mn = (lang === "ta" ? MONTHS_TA : MONTHS_EN)[d.getMonth()];
      monthly.push({ key, label: d.getMonth() === 0 || monthly.length === 0 ? `${mn} ${String(d.getFullYear()).slice(2)}` : mn, parts: {} });
    }
    const idx = new Map(monthly.map((m, i) => [m.key, i]));
    tot.monthly.forEach((x) => {
      const i = idx.get(x.month);
      if (i !== undefined) monthly[i].parts[x.mode] = (monthly[i].parts[x.mode] || 0) + x.amount;
    });
    const best = monthly.reduce((b, m) => {
      const v = MODES.reduce((a, k) => a + (m.parts[k] || 0), 0);
      return v > b.v ? { v, label: m.key } : b;
    }, { v: 0, label: "" });

    // Collectors
    const coll = new Map<string, { amt: number; n: number }>();
    tot.collectors.forEach((x) => {
      const k = x.name || L("தெரியவில்லை", "Unknown");
      const c = coll.get(k) || { amt: 0, n: 0 };
      c.amt += x.amount;
      c.n += x.count;
      coll.set(k, c);
    });
    const collectors = [...coll.entries()].sort((a, b) => b[1].amt - a[1].amt);

    // Member status (all-time)
    // New (current) tax only — old tax is a separate ledger
    const tax = (m: MemberSummary) => Number(m.new_tax);
    const full = ms.filter((m) => tax(m) > 0 && Number(m.new_pending) <= 0);
    const partial = ms.filter((m) => Number(m.new_paid) > 0 && Number(m.new_pending) > 0);
    const none = ms.filter((m) => Number(m.new_paid) <= 0 && Number(m.new_pending) > 0);

    // Old tax — from its own receipt book
    const oldRows = ms
      .filter((m) => Number(m.old_tax) > 0)
      .map((m) => {
        const old = Number(m.old_tax);
        const cleared = Number(m.old_paid);
        return { m, old, cleared, due: Number(m.old_pending) };
      });
    const oldTotal = oldRows.reduce((a, x) => a + x.old, 0);
    const oldCleared = oldRows.reduce((a, x) => a + x.cleared, 0);
    const oldDue = oldRows.filter((x) => x.due > 0).sort((a, b) => b.due - a.due);

    // Pending
    const pendingTotal = ms.reduce((a, m) => a + Math.max(0, Number(m.new_pending)), 0);
    const topPending = ms.filter((m) => Number(m.new_pending) > 0).sort((a, b) => Number(b.new_pending) - Number(a.new_pending)).slice(0, 15);
    const sixAgo = monthsAgoISO(6);
    const dormant = ms
      .filter((m) => Number(m.new_pending) > 0 && (!m.last_paid_on || m.last_paid_on < sixAgo))
      .sort((a, b) => (a.last_paid_on || "").localeCompare(b.last_paid_on || "") || Number(b.new_pending) - Number(a.new_pending));

    // Kulam ranking (all-time)
    const byKulam = new Map<number, { name: string; tax: number; paid: number; pending: number; n: number }>();
    members.forEach((m) => {
      const k = byKulam.get(m.kulam_id) || { name: m.kulam_name, tax: 0, paid: 0, pending: 0, n: 0 };
      k.tax += tax(m);
      k.paid += Number(m.new_paid);
      k.pending += Math.max(0, Number(m.new_pending));
      k.n++;
      byKulam.set(m.kulam_id, k);
    });
    const kulamRank = [...byKulam.values()].map((k) => ({ ...k, p: pct(k.paid, k.tax) })).sort((a, b) => b.p - a.p);
    const kulamPendingRank = [...byKulam.values()].sort((a, b) => b.pending - a.pending);

    return { ms, receipts, total, modes, payers, monthly, best, collectors, full, partial, none, oldTotal, oldCleared, oldDue, pendingTotal, topPending, dormant, kulamRank, kulamPendingRank, sixAgo };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, tot, from, to, kulamId, lang]);

  function doExport(kind: ExportKind) {
    if (!r) return;
    const kName = kulamId ? kulams.find((k) => k.id === kulamId)?.name : null;
    return exportFile(kind, exportName(kName, "report", from || to ? `${from || "start"}-to-${to || "today"}` : undefined), {
      Monthly: r.monthly.map((m) => ({ Month: m.key, Cash: m.parts.Cash || 0, Account: m.parts.Account || 0, UPI: m.parts.UPI || 0, Total: MODES.reduce((a, k) => a + (m.parts[k] || 0), 0) })),
      Kulam_Ranking: r.kulamRank.map((k) => ({ Kulam: k.name, Members: k.n, Total_Tax: k.tax, Paid: k.paid, Pending: k.pending, "Collection %": k.p })),
      Old_Tax_Due: r.oldDue.map((x) => ({ Ref: x.m.ref_number, Name: x.m.name, Kulam: x.m.kulam_name, Mobile: x.m.phone, Old_Tax: x.old, Old_Paid: x.cleared, Old_Pending: x.due })),
      Top_Pending: r.topPending.map((m) => ({ Ref: m.ref_number, Name: m.name, Kulam: m.kulam_name, Mobile: m.phone, New_Pending: Number(m.new_pending), Last_Paid: m.last_paid_on })),
      No_Payment_6_Months: r.dormant.map((m) => ({ Ref: m.ref_number, Name: m.name, Kulam: m.kulam_name, Mobile: m.phone, New_Pending: Number(m.new_pending), Last_Paid: m.last_paid_on || "Never" })),
      Collectors: r.collectors.map(([name, c]) => ({ Collector: name, Receipts: c.n, Amount: c.amt })),
    }, `${t("reports")} · ${from || "…"} – ${to || "…"}`);
  }

  const presets: [string, string, string][] = [
    [L("3 மாதம்", "3 months"), monthsAgoISO(2), todayISO()],
    [L("12 மாதம்", "12 months"), monthsAgoISO(11), todayISO()],
    [L("அனைத்தும்", "All time"), "", ""],
  ];

  return (
    <>
      <PageHeader
        title={t("reports")}
        subtitle={`${L("வசூல், பழைய வரி, நிலுவை பகுப்பாய்வு", "Collection, old tax & pending analysis")}${
          r && loadedTot?.key !== totKey && !cache.totals.has(totKey) ? " · " + t("loading") : ""
        }`}
        actions={canSee ? <ExportButtons onExport={doExport} /> : undefined}
      />

      {/* Filters: one row */}
      <div className="card mb-5 flex flex-wrap items-end gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          {presets.map(([label, f, tt]) => (
            <button
              key={label}
              onClick={() => { setFrom(f); setTo(tt); }}
              className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 sm:px-4 sm:py-2 sm:text-sm ${from === f && to === tt ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid min-w-[260px] flex-1 basis-full grid-cols-2 gap-3 sm:basis-0 sm:grid-cols-3">
          <div>
            <label className="label">{t("from")}</label>
            <input type="date" className="input !py-2" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="label">{t("to")}</label>
            <input type="date" className="input !py-2" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="label">{t("kulam")}</label>
            <select className="input !py-2" value={kulamId} onChange={(e) => setKulamId(Number(e.target.value) || "")}>
              <option value="">{t("allKulams")}</option>
              {kulams.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {!r ? (
        <ListSkeleton rows={5} />
      ) : (
        <div className="space-y-6">
          {/* Headline numbers */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile tone="gold" anim="flip" icon={<BadgeIndianRupee size={18} />} label={L("இந்த காலத்தில் வசூல்", "Collected in period")} value={<Secret allowed={canSee} dark><CountUp value={r.total} /></Secret>} strong />
            <Tile tone="cyan" anim="grow" icon={<TrendingUp size={18} />} label={L("ரசீதுகள் / சராசரி", "Receipts / average")} value={<>{r.receipts} <span className="text-base text-amber-900/50">· <Secret allowed={canSee} dark>{rupees(r.receipts ? r.total / r.receipts : 0)}</Secret></span></>} />
            <Tile tone="sky" anim="wave" icon={<Users2 size={18} />} label={L("செலுத்திய குடும்பங்கள்", "Families who paid")} value={<>{r.payers}<span className="text-base text-amber-900/50"> / {r.ms.length}</span></>} />
            <Tile tone="amber" anim="bloom" icon={<Hourglass size={18} />} label={L("புதிய வரி நிலுவை", "New tax pending")} value={<Secret allowed={canSee} dark><CountUp value={r.pendingTotal} /></Secret>} />
          </div>
          <SecretNote allowed={canSee} dark />

          <div className="grid gap-6">
            {/* Old tax */}
            <Section tone="indigo" anim="rewind" icon={<History size={20} />} title={L("பழைய வரி நிலை (தனி கணக்கு)", "Old tax status (separate ledger)")}>
              <div className="grid grid-cols-3 gap-1.5 text-center sm:gap-2">
                <MiniNum icon={<Wallet size={12} />} anim="hop" iconTone="text-indigo-600" label={L("மொத்த பழைய வரி", "Old tax total")} value={r.oldTotal} show={canSee} />
                <MiniNum icon={<CheckCircle2 size={12} />} anim="pop" iconTone="text-emerald-600" label={L("வசூலானது", "Cleared")} value={r.oldCleared} tone="text-emerald-700" show={canSee} />
                <MiniNum icon={<Hourglass size={12} />} anim="bloom" iconTone="text-red-600" label={L("இன்னும் நிலுவை", "Still due")} value={r.oldTotal - r.oldCleared} tone="text-red-600" show={canSee} />
              </div>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-amber-100">
                <motion.div className="h-full rounded-full" style={{ background: STATUS_COLORS.good }} initial={{ width: 0 }} animate={{ width: `${pct(r.oldCleared, r.oldTotal)}%` }} transition={{ duration: 0.9 }} />
              </div>
              <p className="mt-1 text-right text-xs font-semibold text-amber-900/70">{pct(r.oldCleared, r.oldTotal)}% {L("வசூல்", "cleared")}</p>
              <p className="mt-2 rounded-xl bg-amber-50 p-2 text-[11px] text-amber-900/60">
                {L("பழைய வரி தனி ரசீது புத்தகத்தில் மட்டுமே வசூலிக்கப்படுகிறது; புதிய வரியுடன் கலக்கப்படாது.", "Old tax is collected only in its own receipt book; never mixed with new tax.")}{" "}
                <Link href="/old-tax" className="font-bold text-maroon-700 underline">{t("oldTaxBook")} →</Link>
              </p>
              <PeopleList
                rows={r.oldDue.slice(0, 8).map((x) => ({ m: x.m, right: rupees(x.due), sub: `${L("பழைய", "Old")} ${rupees(x.old)} · ${L("செலுத்தப்பட்டது", "Paid")} ${rupees(x.cleared)}` }))}
                more={r.oldDue.length - 8}
              />
            </Section>
          </div>


          <div className="grid gap-6 lg:grid-cols-2">
            {/* Top pending */}
            <Section tone="amber" anim="bloom" icon={<Hourglass size={20} />} title={L("அதிக நிலுவை – முதல் 15", "Highest pending – top 15")}>
              <PeopleList rows={r.topPending.map((m) => ({ m, right: rupees(m.new_pending), sub: m.last_paid_on ? `${L("கடைசி", "Last")}: ${fmtDate(m.last_paid_on)}` : L("இதுவரை இல்லை", "Never paid") }))} />
            </Section>

            {/* Dormant */}
            <Section tone="red" anim="shake" icon={<UserX size={20} />} title={L("6 மாதமாக செலுத்தாதவர்கள்", "No payment in 6 months")} badge={r.dormant.length}>
              <PeopleList
                rows={r.dormant.slice(0, 15).map((m) => ({ m, right: rupees(m.new_pending), sub: m.last_paid_on ? `${L("கடைசி", "Last")}: ${fmtDate(m.last_paid_on)}` : L("இதுவரை இல்லை", "Never paid") }))}
                more={r.dormant.length - 15}
              />
            </Section>
          </div>

          {/* Payment status — who has not paid (left) and who has fully paid (right) */}
          <Section tone="emerald" anim="wave" icon={<Users2 size={20} />} title={L("புதிய வரி செலுத்திய நிலை", "New tax payment status")}>
            <SegmentBar
              segments={[
                { label: L("முழுவதும் செலுத்தப்பட்டது", "Fully paid"), value: r.full.length, color: STATUS_COLORS.good, icon: "✅" },
                { label: L("பகுதி செலுத்தப்பட்டது", "Part paid"), value: r.partial.length, color: STATUS_COLORS.warning, icon: "⏳" },
                { label: L("செலுத்தப்படவில்லை", "Not paid"), value: r.none.length, color: STATUS_COLORS.critical, icon: "⛔" },
              ]}
            />
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <motion.div {...hoverParent} className="rounded-2xl bg-red-50/50 p-2.5 ring-1 ring-red-100">
                <h3 className="flex items-center gap-2 font-display font-bold text-red-700">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg text-white shadow" style={{ background: grad("red") }}><AnimIcon anim="shake"><Ban size={15} /></AnimIcon></span>
                  {L("செலுத்த வேண்டியவர்கள்", "Yet to pay")}
                  <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-sm">{r.none.length + r.partial.length}</span>
                </h3>
                <div className="max-h-[520px] overflow-y-auto overflow-x-hidden pr-1">
                  <PeopleList
                    rows={[...r.none, ...r.partial]
                      .sort((a, b) => Number(b.new_pending) - Number(a.new_pending))
                      .map((m) => ({
                        m,
                        right: rupees(m.new_pending),
                        sub: Number(m.new_paid) > 0 ? `⏳ ${L("பகுதி செலுத்தப்பட்டது", "Part paid")} ${rupees(m.new_paid)}` : `⛔ ${L("செலுத்தப்படவில்லை", "Not paid")}`,
                      }))}
                  />
                </div>
              </motion.div>
              <motion.div {...hoverParent} className="rounded-2xl bg-emerald-50/50 p-2.5 ring-1 ring-emerald-100">
                <h3 className="flex items-center gap-2 font-display font-bold text-emerald-700">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg text-white shadow" style={{ background: grad("emerald") }}><AnimIcon anim="pop"><CheckCircle2 size={15} /></AnimIcon></span>
                  {L("முழுவதும் செலுத்தியவர்கள்", "Fully paid")}
                  <span className="ml-auto rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm">{r.full.length}</span>
                </h3>
                <div className="max-h-[520px] overflow-y-auto overflow-x-hidden pr-1">
                  <PeopleList
                    tone="text-emerald-700"
                    rows={r.full
                      .slice()
                      .sort((a, b) => (b.last_paid_on || "").localeCompare(a.last_paid_on || ""))
                      .map((m) => ({ m, right: rupees(m.new_paid), sub: m.last_paid_on ? `${L("கடைசி", "Last")}: ${fmtDate(m.last_paid_on)}` : undefined }))}
                  />
                </div>
              </motion.div>
            </div>
          </Section>

        </div>
      )}
    </>
  );
}

function Section({ icon, title, children, badge, tone, anim }: { icon: React.ReactNode; title: string; children: React.ReactNode; badge?: number; tone: Tone; anim: AnimName }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} className="card relative overflow-hidden">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: `linear-gradient(90deg, ${TONE[tone][1]}, ${TONE[tone][0]}88)` }} />
      <motion.div {...hoverParent} className="p-4 sm:p-5" style={{ perspective: 200 }}>
        <h2 className="mb-4 flex items-center gap-2 font-display text-base sm:text-lg font-bold text-maroon-800">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow" style={{ background: grad(tone) }}>
            <AnimIcon anim={anim} origin={anim === "grow" ? "bottom" : "center"}>{icon}</AnimIcon>
          </span>
          {title}
          {badge !== undefined && <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-sm text-red-700">{badge}</span>}
        </h2>
        {children}
      </motion.div>
    </motion.section>
  );
}

function Tile({ icon, label, value, strong, tone, anim }: { icon: React.ReactNode; label: string; value: React.ReactNode; strong?: boolean; tone: Tone; anim: AnimName }) {
  return (
    <motion.div
      {...hoverParent}
      variants={{ rest: { y: 0 }, hover: { y: -3 } }}
      className={`rounded-2xl p-3 sm:p-4 ${strong ? "temple-gradient text-white shadow-lg" : "card"}`}
      style={{ perspective: 200 }}
    >
      <div className={`flex items-center gap-2 text-xs ${strong ? "text-white/75" : "text-amber-900/60"}`}>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow" style={{ background: grad(tone) }}>
          <AnimIcon anim={anim} origin={anim === "grow" ? "bottom" : "center"}>{icon}</AnimIcon>
        </span>
        {label}
      </div>
      <div className={`money mt-1 font-display text-lg font-extrabold sm:text-2xl ${strong ? "text-gold-300" : "text-maroon-900"}`}>{value}</div>
    </motion.div>
  );
}

function MiniNum({ label, value, tone = "text-maroon-900", icon, anim, iconTone, show = true }: { label: string; value: number; tone?: string; icon: React.ReactNode; anim: AnimName; iconTone: string; show?: boolean | null }) {
  return (
    <div className="rounded-2xl bg-white px-1.5 py-2.5 ring-1 ring-amber-100 sm:p-3">
      <div className="flex items-center justify-center gap-1 text-[11px] leading-tight text-amber-900/60">
        <span className={iconTone}><AnimIcon anim={anim}>{icon}</AnimIcon></span>
        {label}
      </div>
      <div className={`money mt-1 font-display text-[13px] font-extrabold sm:text-lg ${tone}`}><Secret allowed={show} dark>{rupees(value)}</Secret></div>
    </div>
  );
}

function PeopleList({ rows, more = 0, tone = "text-red-600" }: { rows: { m: MemberSummary; right: string; sub?: string }[]; more?: number; tone?: string }) {
  if (!rows.length) return <p className="py-6 text-center text-amber-900/50">🪔 —</p>;
  return (
    <ul className="mt-3 divide-y divide-amber-100">
      {rows.map(({ m, right, sub }) => (
        <li key={m.id} className="flex items-center gap-3 py-2.5">
          <AvatarCall name={m.name} path={m.photo_path} phone={m.phone} size={42} ring={false} href={`/members/${m.id}`} />
          <Link href={`/members/${m.id}`} className="flex min-w-0 flex-1 items-center gap-2 pl-1">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-maroon-900">{m.name}</div>
              <div className="truncate text-[11px] text-amber-900/55">{m.ref_number} · {m.kulam_name}</div>
              {sub && <div className="truncate text-[11px] text-amber-900/55">{sub}</div>}
            </div>
            <span className={`money shrink-0 font-display text-sm font-extrabold sm:text-base ${tone}`}>{right}</span>
          </Link>
        </li>
      ))}
      {more > 0 && <li className="pt-2 text-center text-xs text-amber-900/55">+{more} — Excel</li>}
    </ul>
  );
}
