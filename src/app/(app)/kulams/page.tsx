"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Download, Users, FileSpreadsheet } from "lucide-react";
import { useApp } from "@/components/Providers";
import { Bar, CountUp, ListSkeleton, PageHeader, fadeUp, stagger } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { exportExcel, loadMembers } from "@/lib/data";
import { pct, rupees } from "@/lib/format";
import type { KulamSummary } from "@/lib/types";

export default function KulamsPage() {
  const { t } = useApp();
  const [rows, setRows] = useState<KulamSummary[] | null>(null);

  useEffect(() => {
    supabase().from("kulam_summary").select("*").order("sort_order").then(({ data }) => setRows((data || []) as KulamSummary[]));
  }, []);

  const total = (rows || []).reduce(
    (a, k) => ({
      members: a.members + Number(k.members),
      old_tax: a.old_tax + Number(k.old_tax),
      new_tax: a.new_tax + Number(k.new_tax),
      paid_tax: a.paid_tax + Number(k.paid_tax),
      pending_tax: a.pending_tax + Number(k.pending_tax),
    }),
    { members: 0, old_tax: 0, new_tax: 0, paid_tax: 0, pending_tax: 0 }
  );

  function exportSummary() {
    const map = (name: string, k: typeof total) => ({
      Kulam: name,
      Members: k.members,
      "Collection %": pct(k.paid_tax, k.old_tax + k.new_tax),
      Paid_Tax: k.paid_tax,
      Pending_Tax: k.pending_tax,
      Old_Tax: k.old_tax,
      New_Tax: k.new_tax,
    });
    exportExcel(`kulam-summary.xlsx`, {
      Summary: [
        map("Total", total),
        ...(rows || []).map((k) =>
          map(k.name, { members: Number(k.members), old_tax: Number(k.old_tax), new_tax: Number(k.new_tax), paid_tax: Number(k.paid_tax), pending_tax: Number(k.pending_tax) })
        ),
      ],
    });
  }

  async function exportPending(k?: KulamSummary) {
    const ms = (await loadMembers()).filter((m) => m.active && Number(m.pending_tax) > 0 && (!k || m.kulam_id === k.id));
    exportExcel(`pending-${k ? k.code : "all"}.xlsx`, {
      Pending: ms.map((m) => ({
        Ref_Number: m.ref_number,
        Name: m.name,
        Ref_Name: m.ref_name,
        Kulam: m.kulam_name,
        Mobile: m.phone,
        Total_Tax: Number(m.old_tax) + Number(m.new_tax),
        Paid: Number(m.paid_tax),
        Pending: Number(m.pending_tax),
      })),
    });
  }

  return (
    <>
      <PageHeader
        title={t("kulams")}
        actions={
          <>
            <button onClick={() => exportPending()} className="btn btn-ghost !py-2 text-sm">
              <FileSpreadsheet size={16} /> {t("pending")} Excel
            </button>
            <button onClick={exportSummary} className="btn btn-primary !py-2 text-sm">
              <Download size={16} /> {t("exportExcel")}
            </button>
          </>
        }
      />
      {!rows ? (
        <ListSkeleton />
      ) : (
        <>
          <div className="temple-gradient mb-5 grid grid-cols-2 gap-3 rounded-3xl p-5 text-white shadow-xl md:grid-cols-5">
            <Tot label={t("members")} value={total.members} plain />
            <Tot label={t("oldTax")} value={total.old_tax} />
            <Tot label={t("newTax")} value={total.new_tax} />
            <Tot label={t("paid")} value={total.paid_tax} />
            <Tot label={t("pending")} value={total.pending_tax} gold />
          </div>
          <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((k) => {
              const tax = Number(k.old_tax) + Number(k.new_tax);
              const p = pct(Number(k.paid_tax), tax);
              return (
                <motion.div key={k.id} variants={fadeUp} whileHover={{ y: -4 }} className="card relative overflow-hidden p-5">
                  <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br from-gold-300/30 to-saffron-400/20" />
                  <div className="relative flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold leading-tight text-maroon-800">{k.name}</h3>
                      <div className="mt-1 flex items-center gap-1 text-xs text-amber-900/60">
                        <Users size={13} /> {k.members} · {k.code}
                      </div>
                    </div>
                    <div className={`font-display text-2xl font-extrabold ${p >= 75 ? "text-emerald-600" : p >= 50 ? "text-saffron-600" : "text-red-600"}`}>{p}%</div>
                  </div>
                  <Bar value={p} className="relative mt-3" />
                  <div className="relative mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-white p-2 ring-1 ring-amber-100">
                      <div className="text-amber-900/60">{t("oldTax")}</div>
                      <div className="font-bold text-maroon-900">{rupees(k.old_tax)}</div>
                    </div>
                    <div className="rounded-xl bg-white p-2 ring-1 ring-amber-100">
                      <div className="text-amber-900/60">{t("newTax")}</div>
                      <div className="font-bold text-maroon-900">{rupees(k.new_tax)}</div>
                    </div>
                  </div>
                  <div className="relative mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-amber-50 p-2">
                      <div className="text-amber-900/60">{t("totalTax")}</div>
                      <div className="font-bold text-maroon-900">{rupees(tax)}</div>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-2">
                      <div className="text-emerald-800/70">{t("paid")}</div>
                      <div className="font-bold text-emerald-700">{rupees(k.paid_tax)}</div>
                    </div>
                    <div className="rounded-xl bg-red-50 p-2">
                      <div className="text-red-800/70">{t("pending")}</div>
                      <div className="font-bold text-red-600">{rupees(k.pending_tax)}</div>
                    </div>
                  </div>
                  <div className="relative mt-4 flex gap-2">
                    <Link href={`/members?kulam=${k.id}`} className="btn btn-ghost flex-1 !py-2 text-sm">{t("members")}</Link>
                    <button onClick={() => exportPending(k)} className="btn btn-ghost !py-2 text-sm" aria-label="export pending">
                      <FileSpreadsheet size={16} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </>
      )}
    </>
  );
}

function Tot({ label, value, gold, plain }: { label: string; value: number; gold?: boolean; plain?: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ${gold ? "bg-gold-400 text-maroon-900" : "bg-white/10"}`}>
      <div className={`text-xs ${gold ? "text-maroon-800" : "text-white/70"}`}>{label}</div>
      <div className="font-display text-xl font-extrabold">
        <CountUp value={value} prefix={plain ? "" : "₹"} />
      </div>
    </div>
  );
}
