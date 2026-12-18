"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, History, Hourglass, Landmark, TrendingUp, Users, Wallet } from "lucide-react";
import { AnimIcon, NAV_STYLE, hoverParent, type AnimName } from "@/components/AnimIcon";

/** Card accent by collection progress: green ≥75%, saffron ≥50%, red below. */
const progressColour = (p: number) => (p >= 75 ? "#059669" : p >= 50 ? "#EA580C" : "#DC2626");
import { useApp } from "@/components/Providers";
import { ExportButtons } from "@/components/ExportButtons";
import { Bar, CountUp, ListSkeleton, PageHeader, fadeUp, stagger } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { exportFile, exportName, type ExportKind, loadMembers } from "@/lib/data";
import { pct, rupees } from "@/lib/format";
import { Secret, SecretNote, useFinanceAccess } from "@/components/FinanceGate";
import { scopedKulams, type KulamSummary } from "@/lib/types";

export default function KulamsPage() {
  const { t, lang, profile } = useApp();
  const [rows, setRows] = useState<KulamSummary[] | null>(null);
  const scope = scopedKulams(profile);
  const canSee = useFinanceAccess();
  const R = (v: number, dark = true) => <Secret allowed={canSee} dark={dark}>{rupees(v)}</Secret>;

  useEffect(() => {
    supabase().from("kulam_summary").select("*").order("sort_order").then(({ data }) => setRows(((data || []) as KulamSummary[]).filter((k) => !scope || scope.includes(k.id))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope?.join(",")]);

  const total = (rows || []).reduce(
    (a, k) => ({
      members: a.members + Number(k.members),
      new_tax: a.new_tax + Number(k.new_tax),
      new_paid: a.new_paid + Number(k.new_paid),
      new_pending: a.new_pending + Number(k.new_pending),
      old_tax: a.old_tax + Number(k.old_tax),
      old_paid: a.old_paid + Number(k.old_paid),
      old_pending: a.old_pending + Number(k.old_pending),
    }),
    { members: 0, new_tax: 0, new_paid: 0, new_pending: 0, old_tax: 0, old_paid: 0, old_pending: 0 }
  );

  function exportSummary(kind: ExportKind) {
    const map = (name: string, k: typeof total) => ({
      Kulam: name,
      Members: k.members,
      "New Tax Collection %": pct(k.new_paid, k.new_tax),
      New_Tax: k.new_tax,
      New_Paid: k.new_paid,
      New_Pending: k.new_pending,
      Old_Tax: k.old_tax,
      Old_Paid: k.old_paid,
      Old_Pending: k.old_pending,
    });
    return exportFile(kind, exportName(null, "summary"), {
      Summary: [
        map("Total", total),
        ...(rows || []).map((k) =>
          map(k.name, {
            members: Number(k.members),
            new_tax: Number(k.new_tax),
            new_paid: Number(k.new_paid),
            new_pending: Number(k.new_pending),
            old_tax: Number(k.old_tax),
            old_paid: Number(k.old_paid),
            old_pending: Number(k.old_pending),
          })
        ),
      ],
    }, t("kulams"));
  }

  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const listChoices = [
    { value: "pending", label: `⏳ ${L("நிலுவை உள்ளவர்கள் மட்டும்", "Pending only")}`, hint: L("இன்னும் செலுத்த வேண்டியவர்கள்", "Members who still owe tax") },
    { value: "all", label: `📋 ${L("முழு பட்டியல்", "Full list")}`, hint: L("அனைவரும், நிலையுடன்", "Everyone, with paid status") },
  ];

  async function exportList(kind: ExportKind, k?: KulamSummary, which: string = "pending") {
    const all = which === "all";
    const status = (m: { new_tax: number | string; new_paid: number | string; new_pending: number | string }) =>
      Number(m.new_pending) <= 0 ? (Number(m.new_tax) > 0 ? t("fullyPaid") : "—") : Number(m.new_paid) > 0 ? t("partPaid") : t("notPaid");
    const ms = (await loadMembers())
      .filter((m) => m.active && (all || Number(m.new_pending) > 0 || Number(m.old_pending) > 0) && (!k || m.kulam_id === k.id))
      .sort((a, b) => String(a.ref_number).localeCompare(String(b.ref_number), undefined, { numeric: true }));
    const sheet = all ? "Full list" : "Pending";
    return exportFile(kind, exportName(k?.name, all ? "full-list" : "pending"), {
      [sheet]: ms.map((m) => ({
        Ref_Number: m.ref_number,
        Name: m.name,
        Ref_Name: m.ref_name,
        Kulam: m.kulam_name,
        Mobile: m.phone,
        New_Tax: Number(m.new_tax),
        New_Paid: Number(m.new_paid),
        New_Pending: Number(m.new_pending),
        Old_Tax: Number(m.old_tax),
        Old_Paid: Number(m.old_paid),
        Old_Pending: Number(m.old_pending),
        Status: status(m),
      })),
    }, `${all ? L("முழு பட்டியல்", "Full list") : t("pending")} · ${k ? k.name : t("allKulams")}`);
  }

  return (
    <>
      <PageHeader
        title={t("kulams")}
        actions={
          <>
            {canSee && <ExportButtons label={L("பட்டியல்", "List")} choices={listChoices} onExport={(kind, c) => exportList(kind, undefined, c)} />}
            {canSee && <ExportButtons label={t("kulams")} onExport={exportSummary} />}
          </>
        }
      />
      {!rows ? (
        <ListSkeleton />
      ) : (
        <>
          <div className="temple-gradient mb-5 grid grid-cols-2 gap-3 rounded-3xl p-5 text-white shadow-xl md:grid-cols-5">
            <Tot icon={<Users size={15} />} anim="wave" colour={NAV_STYLE["/members"].c} label={t("members")} value={total.members} plain />
            <Tot icon={<Wallet size={15} />} anim="hop" colour={NAV_STYLE["/"].c} label={t("newTax")} value={total.new_tax} hide={!canSee} />
            <Tot icon={<CheckCircle2 size={15} />} anim="pop" colour="#6EE7B7" label={t("paid")} value={total.new_paid} hide={!canSee} />
            <Tot icon={<Hourglass size={15} />} anim="bloom" colour="#B45309" label={t("pending")} value={total.new_pending} gold hide={!canSee} />
            <Tot icon={<TrendingUp size={15} />} anim="grow" colour={NAV_STYLE["/reports"].c} label={t("progress")} value={pct(total.new_paid, total.new_tax)} plain suffix="%" />
            {canSee === false && (
              <div className="col-span-2 md:col-span-5">
                <SecretNote allowed={canSee} />
              </div>
            )}
          </div>
          {total.old_tax > 0 && (
            <Link href="/old-tax" className="mb-5 block rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50 transition hover:shadow-md">
              <motion.div {...hoverParent} className="grid grid-cols-3 gap-2 p-4 text-center">
              <div className="col-span-3 flex items-center gap-2 text-left font-display font-bold text-amber-900">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow" style={{ background: `linear-gradient(135deg, ${NAV_STYLE["/old-tax"].c}, ${NAV_STYLE["/old-tax"].d})` }}>
                  <AnimIcon href="/old-tax"><History size={17} /></AnimIcon>
                </span>
                {t("oldTaxBook")}
              </div>
              <div><div className="text-[11px] text-amber-900/60">{t("oldTax")}</div><div className="font-bold text-amber-950">{R(total.old_tax)}</div></div>
              <div><div className="text-[11px] text-amber-900/60">{t("paid")}</div><div className="font-bold text-emerald-700">{R(total.old_paid)}</div></div>
              <div><div className="text-[11px] text-amber-900/60">{t("pending")}</div><div className="font-bold text-amber-700">{R(total.old_pending)}</div></div>
              </motion.div>
            </Link>
          )}
          <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((k) => {
              const p = pct(Number(k.new_paid), Number(k.new_tax));
              const pc = progressColour(p);
              return (
                <motion.div key={k.id} variants={fadeUp} whileHover={{ y: -4 }} className="card relative overflow-hidden">
                  <motion.div {...hoverParent} className="relative p-5" style={{ perspective: 200 }}>
                  <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: `linear-gradient(90deg, ${pc}, ${pc}55)` }} />
                  <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full" style={{ background: `radial-gradient(circle, ${pc}33, ${pc}0D)` }} />
                  <div className="relative flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow" style={{ background: `linear-gradient(135deg, ${NAV_STYLE["/kulams"].c}, ${NAV_STYLE["/kulams"].d})` }}>
                        <AnimIcon href="/kulams"><Landmark size={22} /></AnimIcon>
                      </span>
                      <div>
                        <h3 className="font-display text-lg font-bold leading-tight text-maroon-800">{k.name}</h3>
                        <div className="mt-1 flex items-center gap-1 text-xs text-amber-900/60">
                          <span style={{ color: NAV_STYLE["/members"].d }}><AnimIcon href="/members"><Users size={13} /></AnimIcon></span> {k.members} · {k.code}
                        </div>
                      </div>
                    </div>
                    <div className={`shrink-0 whitespace-nowrap font-display text-2xl font-extrabold ${p >= 75 ? "text-emerald-600" : p >= 50 ? "text-saffron-600" : "text-red-600"}`}>{p}%</div>
                  </div>
                  <Bar value={p} className="relative mt-3" />
                  <div className="relative mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-orange-50 p-2 ring-1 ring-orange-100">
                      <div className="flex flex-col items-center gap-0.5 leading-tight text-amber-900/60"><span className="text-orange-600"><AnimIcon anim="hop"><Wallet size={12} /></AnimIcon></span>{t("newTax")}</div>
                      <div className="font-bold text-maroon-900">{R(k.new_tax)}</div>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-2">
                      <div className="flex flex-col items-center gap-0.5 leading-tight text-emerald-800/70"><span className="text-emerald-600"><AnimIcon anim="pop"><CheckCircle2 size={12} /></AnimIcon></span>{t("collected")}</div>
                      <div className="font-bold text-emerald-700">{R(k.new_paid)}</div>
                    </div>
                    <div className="rounded-xl bg-red-50 p-2">
                      <div className="flex flex-col items-center gap-0.5 leading-tight text-red-800/70"><span className="text-red-600"><AnimIcon anim="bloom"><Hourglass size={12} /></AnimIcon></span>{t("pending")}</div>
                      <div className="font-bold text-red-600">{R(k.new_pending)}</div>
                    </div>
                  </div>
                  {Number(k.old_tax) > 0 && (
                    <div className="relative mt-2 flex items-center justify-between rounded-xl border border-dashed border-amber-300 bg-amber-50/70 px-3 py-2 text-xs">
                      <span className="flex items-center gap-1 font-semibold text-amber-900"><span style={{ color: NAV_STYLE["/old-tax"].d }}><AnimIcon href="/old-tax"><History size={13} /></AnimIcon></span> {t("oldTax")} {R(k.old_tax)}</span>
                      <span className="font-bold text-amber-700">{t("pending")} {R(k.old_pending)}</span>
                    </div>
                  )}
                  <div className="relative mt-4 flex gap-2">
                    <Link href={`/members?kulam=${k.id}`} className="btn btn-ghost flex-1 !py-2 text-sm">
                      <span style={{ color: NAV_STYLE["/members"].d }}><AnimIcon href="/members"><Users size={15} /></AnimIcon></span> {t("members")}
                    </Link>
                    {canSee && <ExportButtons compact label={k.name} choices={listChoices} onExport={(kind, c) => exportList(kind, k, c)} />}
                  </div>
                  </motion.div>
                </motion.div>
              );
            })}
          </motion.div>
        </>
      )}
    </>
  );
}

function Tot({ label, value, gold, plain, suffix, icon, anim, colour, hide }: { label: string; value: number; gold?: boolean; plain?: boolean; suffix?: string; icon: React.ReactNode; anim: AnimName; colour: string; hide?: boolean }) {
  return (
    <motion.div
      {...hoverParent}
      variants={{ rest: { y: 0 }, hover: { y: -3 } }}
      className={`rounded-2xl p-3 ${gold ? "bg-gold-400 text-maroon-900" : "bg-white/10"}`}
      style={{ perspective: 200 }}
    >
      <div className={`flex items-center gap-1.5 text-xs ${gold ? "text-maroon-800" : "text-white/70"}`}>
        <span className="flex h-6 w-6 items-center justify-center rounded-lg" style={{ background: gold ? "rgba(255,255,255,.45)" : `${colour}33`, color: colour }}>
          <AnimIcon anim={anim} origin={anim === "grow" ? "bottom" : "center"}>{icon}</AnimIcon>
        </span>
        {label}
      </div>
      <div className="font-display text-xl font-extrabold">
        <Secret allowed={!hide} dark={gold}>
          <CountUp value={value} prefix={plain ? "" : "₹"} />
        </Secret>
        {suffix}
      </div>
    </motion.div>
  );
}
