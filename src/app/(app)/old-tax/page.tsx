"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { History, IndianRupee, Pencil, Search } from "lucide-react";
import { useApp } from "@/components/Providers";
import { useFinanceAccess } from "@/components/FinanceGate";
import { ExportButtons } from "@/components/ExportButtons";
import { Avatar } from "@/components/Avatar";
import { AvatarCall, CallButton, WithCall } from "@/components/CallButton";
import { ReceiptEditor } from "@/components/ReceiptEditor";
import { CountUp, Empty, ListSkeleton, PageHeader, Segmented } from "@/components/ui";
import { exportFile, exportName, type ExportKind, loadOldTaxMembers, loadPayments } from "@/lib/data";
import { fmtDate, pct, rupees } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { canCollect, isStaff, type Kulam, type MemberSummary, type PaymentDetail } from "@/lib/types";
import { makeMatcher } from "@/lib/search";

/** Old tax register: its own member ledger and its own receipt book, never mixed with new tax. */
export default function OldTaxPage() {
  const { t, profile } = useApp();
  const canSee = useFinanceAccess();
  const router = useRouter();
  const [members, setMembers] = useState<MemberSummary[] | null>(null);
  const [receipts, setReceipts] = useState<PaymentDetail[] | null>(null);
  const [kulams, setKulams] = useState<Kulam[]>([]);
  const [kulam, setKulam] = useState<number | "">("");
  const [status, setStatus] = useState<"all" | "pending" | "cleared">("pending");
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"ledger" | "receipts">("ledger");
  const [edit, setEdit] = useState<PaymentDetail | null>(null);
  const [tick, setTick] = useState(0);
  const role = profile?.role;

  useEffect(() => {
    if (profile && !isStaff(profile.role)) router.replace("/");
  }, [profile, router]);

  useEffect(() => {
    loadOldTaxMembers().then(setMembers);
    loadPayments(undefined, "old").then(setReceipts);
  }, [tick]);

  useEffect(() => {
    supabase().from("kulams").select("*").order("sort_order").then(({ data }) => setKulams((data || []) as Kulam[]));
  }, []);

  const totals = useMemo(() => {
    const ms = (members || []).filter((m) => !kulam || m.kulam_id === kulam);
    return {
      old: ms.reduce((a, m) => a + Number(m.old_tax), 0),
      paid: ms.reduce((a, m) => a + Number(m.old_paid), 0),
      pending: ms.reduce((a, m) => a + Math.max(0, Number(m.old_pending)), 0),
      families: ms.length,
      cleared: ms.filter((m) => Number(m.old_pending) <= 0).length,
    };
  }, [members, kulam]);

  const list = useMemo(() => {
    const match = makeMatcher(q);
    return (members || [])
      .filter((m) => !kulam || m.kulam_id === kulam)
      .filter((m) => (status === "pending" ? Number(m.old_pending) > 0 : status === "cleared" ? Number(m.old_pending) <= 0 : true))
      .filter((m) => match(m.name, m.ref_number, m.ref_name, m.phone))
      .sort((a, b) => Number(b.old_pending) - Number(a.old_pending));
  }, [members, kulam, status, q]);

  const recList = useMemo(() => {
    const match = makeMatcher(q);
    return (receipts || [])
      .filter((r) => !kulam || r.kulam_id === kulam)
      .filter((r) => match(r.member_name, r.ref_number, String(r.receipt_no)));
  }, [receipts, kulam, q]);

  function doExport(kind: ExportKind) {
    const kName = kulam ? kulams.find((k) => k.id === kulam)?.name : null;
    const nature = status === "pending" ? "old-tax-pending" : status === "cleared" ? "old-tax-cleared" : "old-tax";
    return exportFile(kind, exportName(kName, nature), {
      Old_Tax_Ledger: list.map((m) => ({
        Ref_Number: m.ref_number,
        Name: m.name,
        Ref_Name: m.ref_name,
        Kulam: m.kulam_name,
        Mobile: m.phone,
        Old_Tax: Number(m.old_tax),
        Old_Paid: Number(m.old_paid),
        Old_Pending: Number(m.old_pending),
      })),
      Old_Tax_Receipts: recList.map((r) => ({
        Receipt_No: r.receipt_no,
        Date: fmtDate(r.paid_on),
        Ref_Number: r.ref_number,
        Name: r.member_name,
        Kulam: r.kulam_name,
        Amount: Number(r.amount),
        Mode: r.mode,
        Remarks: r.remarks,
        Collected_By: r.collector_name,
      })),
    }, t("oldTaxBook"));
  }

  const p = pct(totals.paid, totals.old);

  return (
    <>
      <PageHeader
        title={`🕰️ ${t("oldTaxBook")}`}
        subtitle={t("oldNumbering")}
        actions={
          <>
            {canCollect(role) && (
              <Link href="/collect?book=old" className="btn btn-primary !py-2 text-sm">
                <IndianRupee size={16} /> {t("oldBook")}
              </Link>
            )}
            {canSee && <ExportButtons onExport={doExport} />}
          </>
        }
      />

      {/* Summary */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-5 rounded-3xl border-2 border-dashed border-amber-300 bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100 p-5"
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Box label={t("oldTax")} value={<CountUp value={totals.old} />} />
          <Box label={t("oldPaid")} value={<CountUp value={totals.paid} />} tone="text-emerald-700" />
          <Box label={t("oldPending")} value={<CountUp value={totals.pending} />} tone="text-amber-800" strong />
          <Box label={t("members")} value={<>{totals.cleared} / {totals.families} ✅</>} />
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/70">
          <motion.div className="h-full rounded-full bg-[#008a17]" initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 0.9 }} />
        </div>
        <p className="mt-1 text-right text-xs font-semibold text-amber-900/70">{p}% {t("collected")}</p>
      </motion.div>

      {/* Filters */}
      <div className="card mb-4 space-y-3 p-4">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "ledger", label: `${t("members")} (${list.length})` },
            { value: "receipts", label: `${t("oldReceipts")} (${recList.length})` },
          ]}
        />
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-900/40" />
            <input className="input !pl-10 !py-2" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="input !py-2" value={kulam} onChange={(e) => setKulam(Number(e.target.value) || "")}>
            <option value="">{t("allKulams")}</option>
            {kulams.map((k) => (
              <option key={k.id} value={k.id}>{k.name}</option>
            ))}
          </select>
          {tab === "ledger" && (
            <Segmented
              value={status}
              onChange={setStatus}
              options={[
                { value: "pending", label: t("pending") },
                { value: "cleared", label: t("paid") },
                { value: "all", label: t("all") },
              ]}
            />
          )}
        </div>
      </div>

      {!members || !receipts ? (
        <ListSkeleton />
      ) : tab === "ledger" ? (
        list.length === 0 ? (
          <Empty text={t("noResults")} />
        ) : (
          <>
            {/* Desktop table */}
            <div className="card hidden overflow-hidden md:block">
              <table className="w-full text-sm">
                <thead className="bg-amber-100/70 text-left text-xs uppercase text-amber-900/70">
                  <tr>
                    <th className="p-3">{t("member")}</th>
                    <th className="p-3">{t("kulam")}</th>
                    <th className="p-3 text-right">{t("oldTax")}</th>
                    <th className="p-3 text-right">{t("paid")}</th>
                    <th className="p-3 text-right">{t("pending")}</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {list.map((m) => (
                    <tr key={m.id} className="border-t border-amber-100 hover:bg-amber-50/60">
                      <td className="p-3">
                        <Link href={`/members/${m.id}`} className="flex items-center gap-3">
                          <Avatar name={m.name} path={m.photo_path} size={38} />
                          <div className="min-w-0">
                            <div className="font-semibold text-maroon-900">{m.name}</div>
                            <div className="text-xs text-amber-900/55">{m.ref_number}{m.ref_name ? ` · ${m.ref_name}` : ""}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="p-3 text-amber-900/70">{m.kulam_name}</td>
                      <td className="p-3 text-right font-semibold">{rupees(m.old_tax)}</td>
                      <td className="p-3 text-right font-semibold text-emerald-700">{rupees(m.old_paid)}</td>
                      <td className="p-3 text-right">
                        <PendingPill v={Number(m.old_pending)} />
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-2">
                          {canCollect(role) && Number(m.old_pending) > 0 && (
                            <Link href={`/collect?book=old&member=${m.id}`} className="rounded-full bg-amber-200 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-300">
                              ₹ {t("collect")}
                            </Link>
                          )}
                          <CallButton phone={m.phone} name={m.name} size={34} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <div className="space-y-2 md:hidden">
              {list.map((m) => (
                <div key={m.id} className="card flex items-center gap-3 p-3">
                  <AvatarCall name={m.name} path={m.photo_path} phone={m.phone} size={48} href={`/members/${m.id}`} />
                  <Link href={`/members/${m.id}`} className="flex min-w-0 flex-1 items-center gap-2 pl-1">
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 font-bold leading-snug text-maroon-900">{m.name}</div>
                      <div className="truncate text-xs text-amber-900/55">{m.ref_number} · {m.kulam_name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-amber-900/70">
                        <span>{t("oldTax")} <b>{rupees(m.old_tax)}</b></span>
                        <span className="text-emerald-700">{t("paid")} <b>{rupees(m.old_paid)}</b></span>
                      </div>
                    </div>
                    <PendingPill v={Number(m.old_pending)} />
                  </Link>
                </div>
              ))}
            </div>
          </>
        )
      ) : recList.length === 0 ? (
        <Empty text={t("noPayments")} />
      ) : (
        <div className="space-y-2">
          {recList.map((r) => (
            <div key={r.id} className="card flex items-center gap-3 border-l-4 border-amber-400 p-3.5">
              <WithCall phone={r.member_phone} name={r.member_name} size={40}>
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><History size={20} /></span>
              </WithCall>
              <Link href={`/members/${r.member_id}`} className="min-w-0 flex-1 pl-1">
                <div className="truncate font-semibold text-maroon-900">{r.member_name}</div>
                <div className="truncate text-xs text-amber-900/55">
                  #{r.receipt_no} · {fmtDate(r.paid_on)} · {r.kulam_name} · {r.mode}
                  {r.collector_name ? ` · ${r.collector_name}` : ""}
                </div>
              </Link>
              <div className="money shrink-0 font-display text-base font-extrabold text-amber-700 sm:text-lg">{rupees(r.amount)}</div>
              {role === "super" && (
                <button onClick={() => setEdit(r)} className="rounded-full p-2 text-maroon-700 hover:bg-amber-100" aria-label="edit">
                  <Pencil size={18} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <ReceiptEditor payment={edit} book="old" onClose={() => setEdit(null)} onSaved={() => setTick((x) => x + 1)} />
    </>
  );
}

function Box({ label, value, tone = "text-amber-950", strong }: { label: string; value: React.ReactNode; tone?: string; strong?: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ${strong ? "bg-amber-300/60" : "bg-white/70"}`}>
      <div className="text-xs text-amber-900/70">{label}</div>
      <div className={`font-display text-xl font-extrabold ${tone}`}>{value}</div>
    </div>
  );
}

function PendingPill({ v }: { v: number }) {
  return v > 0 ? (
    <span className="whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-800 ring-1 ring-amber-300">⏳ {rupees(v)}</span>
  ) : (
    <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">✅ 0</span>
  );
}
