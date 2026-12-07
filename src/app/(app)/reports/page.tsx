"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Download, TrendingUp, Hourglass, History, Landmark, UserX, BadgeIndianRupee, Users2 } from "lucide-react";
import { useApp } from "@/components/Providers";
import { CallButton } from "@/components/CallButton";
import { Avatar } from "@/components/Avatar";
import { CountUp, ListSkeleton, PageHeader } from "@/components/ui";
import { Legend, MODE_COLORS, RankBars, SegmentBar, STATUS_COLORS, StackedBars, short } from "@/components/charts";
import { exportExcel, loadMembers, loadPayments } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { fmtDate, pct, rupees, todayISO } from "@/lib/format";
import { isStaff, type Kulam, type MemberSummary, type PaymentDetail } from "@/lib/types";

const MODES = ["Cash", "Account", "UPI"];
const MONTHS_TA = ["ஜன", "பிப்", "மார்", "ஏப்", "மே", "ஜூன்", "ஜூலை", "ஆக", "செப்", "அக்", "நவ", "டிச"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthsAgoISO(n: number) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default function ReportsPage() {
  const { t, lang, profile } = useApp();
  const router = useRouter();
  const [members, setMembers] = useState<MemberSummary[] | null>(null);
  const [payments, setPayments] = useState<PaymentDetail[] | null>(null);
  const [kulams, setKulams] = useState<Kulam[]>([]);
  const [from, setFrom] = useState(monthsAgoISO(11));
  const [to, setTo] = useState(todayISO());
  const [kulamId, setKulamId] = useState<number | "">("");

  useEffect(() => {
    if (profile && !isStaff(profile.role)) router.replace("/");
  }, [profile, router]);

  useEffect(() => {
    loadMembers().then((m) => setMembers(m.filter((x) => x.active)));
    loadPayments().then(setPayments);
    supabase().from("kulams").select("*").order("sort_order").then(({ data }) => setKulams((data || []) as Kulam[]));
  }, []);

  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);

  const r = useMemo(() => {
    if (!members || !payments) return null;
    const ms = members.filter((m) => !kulamId || m.kulam_id === kulamId);
    const ps = payments.filter((p) => (!kulamId || p.kulam_id === kulamId) && (!from || p.paid_on >= from) && (!to || p.paid_on <= to));

    // Collection in range
    const total = ps.reduce((a, p) => a + Number(p.amount), 0);
    const modes: Record<string, number> = { Cash: 0, Account: 0, UPI: 0 };
    ps.forEach((p) => (modes[p.mode] += Number(p.amount)));
    const payers = new Set(ps.map((p) => p.member_id)).size;

    // Monthly buckets across the range
    const monthly: { key: string; label: string; parts: Record<string, number> }[] = [];
    const start = new Date((from || ps.map((p) => p.paid_on).sort()[0] || todayISO()).slice(0, 7) + "-01T00:00:00");
    const end = new Date((to || todayISO()).slice(0, 7) + "-01T00:00:00");
    for (const d = new Date(start); d <= end && monthly.length < 60; d.setMonth(d.getMonth() + 1)) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const mn = (lang === "ta" ? MONTHS_TA : MONTHS_EN)[d.getMonth()];
      monthly.push({ key, label: d.getMonth() === 0 || monthly.length === 0 ? `${mn} ${String(d.getFullYear()).slice(2)}` : mn, parts: {} });
    }
    const idx = new Map(monthly.map((m, i) => [m.key, i]));
    ps.forEach((p) => {
      const i = idx.get(p.paid_on.slice(0, 7));
      if (i !== undefined) monthly[i].parts[p.mode] = (monthly[i].parts[p.mode] || 0) + Number(p.amount);
    });
    const best = monthly.reduce((b, m) => {
      const v = MODES.reduce((a, k) => a + (m.parts[k] || 0), 0);
      return v > b.v ? { v, label: m.key } : b;
    }, { v: 0, label: "" });

    // Collectors
    const coll = new Map<string, { amt: number; n: number }>();
    ps.forEach((p) => {
      const k = p.collector_name || L("தெரியவில்லை", "Unknown");
      const c = coll.get(k) || { amt: 0, n: 0 };
      c.amt += Number(p.amount);
      c.n++;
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

    return { ms, ps, total, modes, payers, monthly, best, collectors, full, partial, none, oldTotal, oldCleared, oldDue, pendingTotal, topPending, dormant, kulamRank, kulamPendingRank, sixAgo };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, payments, from, to, kulamId, lang]);

  function doExport() {
    if (!r) return;
    exportExcel(`report-${from || "all"}-${to || "all"}.xlsx`, {
      Monthly: r.monthly.map((m) => ({ Month: m.key, Cash: m.parts.Cash || 0, Account: m.parts.Account || 0, UPI: m.parts.UPI || 0, Total: MODES.reduce((a, k) => a + (m.parts[k] || 0), 0) })),
      Kulam_Ranking: r.kulamRank.map((k) => ({ Kulam: k.name, Members: k.n, Total_Tax: k.tax, Paid: k.paid, Pending: k.pending, "Collection %": k.p })),
      Old_Tax_Due: r.oldDue.map((x) => ({ Ref: x.m.ref_number, Name: x.m.name, Kulam: x.m.kulam_name, Mobile: x.m.phone, Old_Tax: x.old, Old_Paid: x.cleared, Old_Pending: x.due })),
      Top_Pending: r.topPending.map((m) => ({ Ref: m.ref_number, Name: m.name, Kulam: m.kulam_name, Mobile: m.phone, New_Pending: Number(m.new_pending), Last_Paid: m.last_paid_on })),
      No_Payment_6_Months: r.dormant.map((m) => ({ Ref: m.ref_number, Name: m.name, Kulam: m.kulam_name, Mobile: m.phone, New_Pending: Number(m.new_pending), Last_Paid: m.last_paid_on || "Never" })),
      Collectors: r.collectors.map(([name, c]) => ({ Collector: name, Receipts: c.n, Amount: c.amt })),
    });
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
        subtitle={L("வசூல், பழைய வரி, நிலுவை பகுப்பாய்வு", "Collection, old tax & pending analysis")}
        actions={
          <button onClick={doExport} className="btn btn-primary !py-2 text-sm" disabled={!r}>
            <Download size={16} /> {t("exportExcel")}
          </button>
        }
      />

      {/* Filters: one row */}
      <div className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {presets.map(([label, f, tt]) => (
            <button
              key={label}
              onClick={() => { setFrom(f); setTo(tt); }}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ring-1 ${from === f && to === tt ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3">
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
            <Tile icon={<BadgeIndianRupee size={18} />} label={L("இந்த காலத்தில் வசூல்", "Collected in period")} value={<CountUp value={r.total} />} strong />
            <Tile icon={<TrendingUp size={18} />} label={L("ரசீதுகள் / சராசரி", "Receipts / average")} value={<>{r.ps.length} <span className="text-base text-amber-900/50">· {rupees(r.ps.length ? r.total / r.ps.length : 0)}</span></>} />
            <Tile icon={<Users2 size={18} />} label={L("செலுத்திய குடும்பங்கள்", "Families who paid")} value={<>{r.payers}<span className="text-base text-amber-900/50"> / {r.ms.length}</span></>} />
            <Tile icon={<Hourglass size={18} />} label={L("புதிய வரி நிலுவை", "New tax pending")} value={<CountUp value={r.pendingTotal} />} />
          </div>

          {/* Monthly trend */}
          <Section icon={<TrendingUp size={20} />} title={L("மாதாந்திர வசூல்", "Monthly collection")}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <Legend items={MODES.map((k) => ({ label: k, color: MODE_COLORS[k], value: short(r.modes[k] || 0) }))} />
              {r.best.v > 0 && (
                <span className="rounded-full bg-gold-300/40 px-3 py-1 text-xs font-semibold text-maroon-800">
                  🏆 {L("அதிக வசூல்", "Best month")}: {r.best.label} · {rupees(r.best.v)}
                </span>
              )}
            </div>
            {r.ps.length ? <StackedBars data={r.monthly} keys={MODES} /> : <p className="py-10 text-center text-amber-900/50">{t("noResults")}</p>}
          </Section>

          <div className="grid gap-6">
            {/* Old tax */}
            <Section icon={<History size={20} />} title={L("பழைய வரி நிலை (தனி கணக்கு)", "Old tax status (separate ledger)")}>
              <div className="grid grid-cols-3 gap-2 text-center">
                <MiniNum label={L("மொத்த பழைய வரி", "Old tax total")} value={r.oldTotal} />
                <MiniNum label={L("வசூலானது", "Cleared")} value={r.oldCleared} tone="text-emerald-700" />
                <MiniNum label={L("இன்னும் நிலுவை", "Still due")} value={r.oldTotal - r.oldCleared} tone="text-red-600" />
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
                rows={r.oldDue.slice(0, 8).map((x) => ({ m: x.m, right: rupees(x.due), sub: `${L("பழைய", "Old")} ${rupees(x.old)} · ${L("செலுத்தியது", "Paid")} ${rupees(x.cleared)}` }))}
                more={r.oldDue.length - 8}
              />
            </Section>
          </div>

          {/* Kulam rankings */}
          {!kulamId && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Section icon={<Landmark size={20} />} title={L("குலம் வாரியாக வசூல் %", "Kulam collection %")}>
                <RankBars max={100} items={r.kulamRank.map((k) => ({ label: k.name, value: k.p, sub: `${short(k.paid)} / ${short(k.tax)}` }))} />
              </Section>
              <Section icon={<Hourglass size={20} />} title={L("குலம் வாரியாக நிலுவை", "Pending by kulam")}>
                <RankBars format={(v) => short(v)} items={r.kulamPendingRank.map((k) => ({ label: k.name, value: k.pending, sub: `${k.n} ${L("குடும்பம்", "families")}` }))} />
              </Section>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Top pending */}
            <Section icon={<Hourglass size={20} />} title={L("அதிக நிலுவை – முதல் 15", "Highest pending – top 15")}>
              <PeopleList rows={r.topPending.map((m) => ({ m, right: rupees(m.new_pending), sub: m.last_paid_on ? `${L("கடைசி", "Last")}: ${fmtDate(m.last_paid_on)}` : L("இதுவரை இல்லை", "Never paid") }))} />
            </Section>

            {/* Dormant */}
            <Section icon={<UserX size={20} />} title={L("6 மாதமாக செலுத்தாதவர்கள்", "No payment in 6 months")} badge={r.dormant.length}>
              <PeopleList
                rows={r.dormant.slice(0, 15).map((m) => ({ m, right: rupees(m.new_pending), sub: m.last_paid_on ? `${L("கடைசி", "Last")}: ${fmtDate(m.last_paid_on)}` : L("இதுவரை இல்லை", "Never paid") }))}
                more={r.dormant.length - 15}
              />
            </Section>
          </div>

          {/* Payment status — who has not paid (left) and who has fully paid (right) */}
          <Section icon={<Users2 size={20} />} title={L("புதிய வரி செலுத்திய நிலை", "New tax payment status")}>
            <SegmentBar
              segments={[
                { label: L("முழுவதும்", "Fully paid"), value: r.full.length, color: STATUS_COLORS.good, icon: "✅" },
                { label: L("பகுதி", "Part paid"), value: r.partial.length, color: STATUS_COLORS.warning, icon: "⏳" },
                { label: L("செலுத்தவில்லை", "Not paid"), value: r.none.length, color: STATUS_COLORS.critical, icon: "⛔" },
              ]}
            />
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div className="rounded-2xl bg-red-50/50 p-3 ring-1 ring-red-100">
                <h3 className="flex items-center gap-2 font-display font-bold text-red-700">
                  ⛔ {L("செலுத்த வேண்டியவர்கள்", "Yet to pay")}
                  <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-sm">{r.none.length + r.partial.length}</span>
                </h3>
                <div className="max-h-[520px] overflow-y-auto pr-1">
                  <PeopleList
                    rows={[...r.none, ...r.partial]
                      .sort((a, b) => Number(b.new_pending) - Number(a.new_pending))
                      .map((m) => ({
                        m,
                        right: rupees(m.new_pending),
                        sub: Number(m.new_paid) > 0 ? `⏳ ${L("பகுதி", "Part")} ${rupees(m.new_paid)}` : `⛔ ${L("செலுத்தவில்லை", "Not paid")}`,
                      }))}
                  />
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50/50 p-3 ring-1 ring-emerald-100">
                <h3 className="flex items-center gap-2 font-display font-bold text-emerald-700">
                  ✅ {L("முழுவதும் செலுத்தியவர்கள்", "Fully paid")}
                  <span className="ml-auto rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm">{r.full.length}</span>
                </h3>
                <div className="max-h-[520px] overflow-y-auto pr-1">
                  <PeopleList
                    tone="text-emerald-700"
                    rows={r.full
                      .slice()
                      .sort((a, b) => (b.last_paid_on || "").localeCompare(a.last_paid_on || ""))
                      .map((m) => ({ m, right: rupees(m.new_paid), sub: m.last_paid_on ? `${L("கடைசி", "Last")}: ${fmtDate(m.last_paid_on)}` : undefined }))}
                  />
                </div>
              </div>
            </div>
          </Section>

          {/* Collectors */}
          <Section icon={<BadgeIndianRupee size={20} />} title={L("வசூலாளர் வாரியாக", "By collector")}>
            {r.collectors.length ? (
              <RankBars format={(v) => short(v)} items={r.collectors.map(([name, c]) => ({ label: name, value: c.amt, sub: `${c.n} ${L("ரசீது", "receipts")}` }))} />
            ) : (
              <p className="py-6 text-center text-amber-900/50">{t("noResults")}</p>
            )}
          </Section>
        </div>
      )}
    </>
  );
}

function Section({ icon, title, children, badge }: { icon: React.ReactNode; title: string; children: React.ReactNode; badge?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} className="card p-5">
      <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-maroon-800">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-saffron-400 to-maroon-600 text-white">{icon}</span>
        {title}
        {badge !== undefined && <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-sm text-red-700">{badge}</span>}
      </h2>
      {children}
    </motion.section>
  );
}

function Tile({ icon, label, value, strong }: { icon: React.ReactNode; label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${strong ? "temple-gradient text-white shadow-lg" : "card"}`}>
      <div className={`flex items-center gap-1.5 text-xs ${strong ? "text-white/75" : "text-amber-900/60"}`}>{icon} {label}</div>
      <div className={`mt-1 font-display text-2xl font-extrabold ${strong ? "text-gold-300" : "text-maroon-900"}`}>{value}</div>
    </div>
  );
}

function MiniNum({ label, value, tone = "text-maroon-900" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-amber-100">
      <div className="text-[11px] text-amber-900/60">{label}</div>
      <div className={`font-display text-lg font-extrabold ${tone}`}>{rupees(value)}</div>
    </div>
  );
}

function PeopleList({ rows, more = 0, tone = "text-red-600" }: { rows: { m: MemberSummary; right: string; sub?: string }[]; more?: number; tone?: string }) {
  if (!rows.length) return <p className="py-6 text-center text-amber-900/50">🪔 —</p>;
  return (
    <ul className="mt-3 divide-y divide-amber-100">
      {rows.map(({ m, right, sub }) => (
        <li key={m.id} className="flex items-center gap-3 py-2">
          <Link href={`/members/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={m.name} path={m.photo_path} size={38} ring={false} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-maroon-900">{m.name}</div>
              <div className="truncate text-[11px] text-amber-900/55">{m.ref_number} · {m.kulam_name}{sub ? ` · ${sub}` : ""}</div>
            </div>
            <span className={`font-display font-extrabold ${tone}`}>{right}</span>
          </Link>
          <CallButton phone={m.phone} name={m.name} size={34} />
        </li>
      ))}
      {more > 0 && <li className="pt-2 text-center text-xs text-amber-900/55">+{more} — Excel</li>}
    </ul>
  );
}
