"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Pencil, Search, Banknote, CreditCard, QrCode, Sigma } from "lucide-react";
import { AnimIcon, hoverParent, type AnimName } from "@/components/AnimIcon";

/** Colour, icon and hover animation per payment mode (same colours as the home page stats). */
const MODE: Record<string, { c: string; bg: string; tone: string; Icon: typeof Banknote; a: AnimName }> = {
  Cash: { c: "#047857", bg: "#D1FAE5", tone: "from-emerald-300 to-emerald-500", Icon: Banknote, a: "flip" },
  Account: { c: "#0369A1", bg: "#E0F2FE", tone: "from-sky-300 to-sky-500", Icon: CreditCard, a: "slide" },
  UPI: { c: "#6D28D9", bg: "#EDE9FE", tone: "from-violet-300 to-violet-500", Icon: QrCode, a: "pop" },
};
const modeOf = (m: string) => MODE[m] ?? MODE.Cash;

function ModePill({ mode }: { mode: string }) {
  const s = modeOf(mode);
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: s.bg, color: s.c }}>
      <AnimIcon anim={s.a}><s.Icon size={12} /></AnimIcon> {mode}
    </span>
  );
}
import { useApp } from "@/components/Providers";
import { ExportButtons } from "@/components/ExportButtons";
import { CallButton, WithCall } from "@/components/CallButton";
import { Empty, ListSkeleton, PageHeader } from "@/components/ui";
import { ReceiptEditor } from "@/components/ReceiptEditor";
import { exportFile, exportName, type ExportKind, loadPayments, type Book } from "@/lib/data";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { fmtDate, rupees, todayISO } from "@/lib/format";
import type { Kulam, PaymentDetail } from "@/lib/types";
import { makeMatcher } from "@/lib/search";
import { ShowMore } from "@/components/ShowMore";

const PAGE = 60;

// Results already loaded while the app is open, per filter (book, dates, kulam), so going
// back to a filter or returning to this page shows the list at once; fresh data loads behind.
const rowCache = new Map<string, PaymentDetail[]>();
let kulamCache: Kulam[] = [];

function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export default function ReceiptsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Receipts />
    </Suspense>
  );
}

function Receipts() {
  const { t, profile } = useApp();
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(todayISO());
  const [kulamId, setKulamId] = useState<number | "">("");
  const [mode, setMode] = useState<"" | "Cash" | "Account" | "UPI">("");
  const [q, setQ] = useState("");
  const sp = useSearchParams();
  const [book, setBook] = useState<Book>(sp.get("book") === "old" ? "old" : "new");
  const key = `${book}|${from}|${to}|${kulamId}`;
  const [loaded, setLoaded] = useState<{ key: string; rows: PaymentDetail[] } | null>(() => {
    const hit = rowCache.get(key);
    return hit ? { key, rows: hit } : null;
  });
  // Show the cached list for this filter, else keep the previous list (dimmed) until the new one arrives.
  const cached = rowCache.get(key);
  const rows = loaded?.key === key ? loaded.rows : cached ?? loaded?.rows ?? null;
  const refreshing = loaded?.key !== key;
  const [kulams, setKulams] = useState<Kulam[]>(kulamCache);
  // "Show more" count, back to one page whenever the filter changes.
  const [shown, setShown] = useState({ key: "", n: PAGE });
  const limit = shown.key === key ? shown.n : PAGE;
  const setLimit = (n: number) => setShown({ key, n });
  const [edit, setEdit] = useState<PaymentDetail | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    supabase()
      .from("kulams")
      .select("*")
      .order("sort_order")
      .then(({ data }) => {
        kulamCache = (data || []) as Kulam[];
        setKulams(kulamCache);
      });
  }, []);

  useEffect(() => {
    let current = true; // ignore a slower reply for a filter that is no longer selected
    loadPayments({ from: from || undefined, to: to || undefined, kulamId: kulamId || undefined }, book).then((r) => {
      rowCache.set(key, r);
      if (current) setLoaded({ key, rows: r });
    }, () => current && setLoaded({ key, rows: [] }));
    return () => {
      current = false;
    };
  }, [key, from, to, kulamId, tick, book]);

  const list = useMemo(() => {
    if (!rows) return [];
    const match = makeMatcher(q);
    return rows.filter(
      (r) => (!mode || r.mode === mode) && match(r.member_name, r.ref_number, String(r.receipt_no), r.ref_name)
    );
  }, [rows, q, mode]);

  const sums = useMemo(() => {
    const s = { Cash: 0, Account: 0, UPI: 0, total: 0 };
    for (const r of list) {
      s[r.mode] += Number(r.amount);
      s.total += Number(r.amount);
    }
    return s;
  }, [list]);

  const presets: [string, string, string][] = [
    [t("today"), todayISO(), todayISO()],
    ["7d", daysAgo(6), todayISO()],
    ["30d", daysAgo(30), todayISO()],
    [t("all"), "", ""],
  ];

  function doExport(kind: ExportKind) {
    const kName = kulamId ? kulams.find((k) => k.id === kulamId)?.name : null;
    const nature = `${mode ? mode.toLowerCase() + "-" : ""}${book === "old" ? "old-tax-receipts" : "receipts"}`;
    return exportFile(kind, exportName(kName, nature, from || to ? `${from || "start"}-to-${to || "today"}` : undefined), {
      Receipts: list.map((r) => ({
        Receipt_No: r.receipt_no,
        Date: fmtDate(r.paid_on),
        Ref_Number: r.ref_number,
        Name: r.member_name,
        Ref_Name: r.ref_name,
        Kulam: r.kulam_name,
        Amount: Number(r.amount),
        Mode: r.mode,
        Remarks: r.remarks,
        Collected_By: r.collector_name,
      })),
      Summary: [
        { Mode: "Cash", Amount: sums.Cash },
        { Mode: "Account", Amount: sums.Account },
        { Mode: "UPI", Amount: sums.UPI },
        { Mode: "Total", Amount: sums.total },
      ],
    }, `${book === "old" ? t("oldReceipts") : t("newReceipts")} · ${from || "…"} – ${to || "…"}`);
  }

  return (
    <>
      <PageHeader
        title={book === "old" ? t("oldReceipts") : t("newReceipts")}
        subtitle={rows ? `${list.length}${refreshing ? " · " + t("loading") : ""}` : t("loading")}
        actions={
          <ExportButtons onExport={doExport} />
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/70 p-1.5 ring-1 ring-amber-200 sm:max-w-md">
        {(["new", "old"] as Book[]).map((b) => (
          <button
            key={b}
            onClick={() => setBook(b)}
            className={`relative rounded-xl px-3 py-2.5 text-sm font-bold transition ${book === b ? (b === "old" ? "text-amber-950" : "text-white") : "text-maroon-800"}`}
          >
            {book === b && (
              <motion.span layoutId="rcptBook" className={`absolute inset-0 rounded-xl shadow ${b === "old" ? "bg-gradient-to-r from-amber-300 to-gold-400" : "bg-gradient-to-r from-saffron-500 to-maroon-600"}`} />
            )}
            <span className="relative">{b === "old" ? "🕰️ " + t("oldReceipts") : "🪔 " + t("newReceipts")}</span>
          </button>
        ))}
      </div>

      <div className="card mb-4 space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          {presets.map(([label, f, tt]) => (
            <button
              key={label}
              onClick={() => { setFrom(f); setTo(tt); }}
              className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 sm:px-4 sm:py-1.5 sm:text-sm ${from === f && to === tt ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div>
            <label className="label">{t("from")}</label>
            <input type="date" className="input !py-2" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="label">{t("to")}</label>
            <input type="date" className="input !py-2" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label className="label">{t("kulam")}</label>
            <select className="input !py-2" value={kulamId} onChange={(e) => setKulamId(Number(e.target.value) || "")}>
              <option value="">{t("allKulams")}</option>
              {kulams.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{t("mode")}</label>
            <select className="input !py-2" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="">{t("all")}</option>
              <option>Cash</option>
              <option>Account</option>
              <option>UPI</option>
            </select>
          </div>
        </div>
        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
          <input className="input !pl-11 !py-2.5" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Sum icon={<Sigma size={18} />} anim="twinkle" tone="from-gold-300 to-saffron-500" label="Total" value={sums.total} strong />
        <Sum icon={<Banknote size={18} />} anim={MODE.Cash.a} tone={MODE.Cash.tone} label="Cash" value={sums.Cash} />
        <Sum icon={<CreditCard size={18} />} anim={MODE.Account.a} tone={MODE.Account.tone} label="Account" value={sums.Account} />
        <Sum icon={<QrCode size={18} />} anim={MODE.UPI.a} tone={MODE.UPI.tone} label="UPI" value={sums.UPI} />
      </div>

      <div className={`transition-opacity ${refreshing && !cached && rows ? "pointer-events-none opacity-50" : ""}`}>
      {!rows ? (
        <ListSkeleton />
      ) : list.length === 0 ? (
        <Empty text={t("noResults")} />
      ) : (
        <>
          {/* Mobile cards */}
          <div className="space-y-2 md:hidden">
            {list.slice(0, limit).map((r, i) => {
              const ms = modeOf(r.mode);
              return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 12) * 0.025 }}
                className="card relative overflow-hidden"
              >
                <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: `linear-gradient(180deg, ${ms.c}, ${ms.c}55)` }} />
                <motion.div {...hoverParent} className="flex items-center gap-3 p-3.5 pl-4" style={{ perspective: 200 }}>
                  <WithCall phone={r.member_phone} name={r.member_name} size={48}>
                    <AnimIcon href="/receipts">
                      <div className="flex h-12 w-12 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-violet-100 to-amber-50 text-maroon-800 ring-1 ring-violet-200">
                        <span className="text-[9px] font-semibold">#</span>
                        <span className="-mt-1 text-sm font-extrabold">{r.receipt_no}</span>
                      </div>
                    </AnimIcon>
                  </WithCall>
                  <Link href={`/members/${r.member_id}`} className="min-w-0 flex-1 pl-1">
                    <div className="truncate font-semibold text-maroon-900">{r.member_name}</div>
                    <div className="flex items-center gap-1.5 truncate text-xs text-amber-900/55">
                      {fmtDate(r.paid_on)} · {r.ref_number} <ModePill mode={r.mode} />
                    </div>
                  </Link>
                  <div className="money shrink-0 font-display font-extrabold text-emerald-700">{rupees(r.amount)}</div>
                  {profile?.role === "super" && (
                    <button onClick={() => setEdit(r)} className="shrink-0 p-1.5 text-maroon-700" aria-label="edit">
                      <AnimIcon anim="wave"><Pencil size={16} /></AnimIcon>
                    </button>
                  )}
                </motion.div>
              </motion.div>
              );
            })}
          </div>
          {/* Desktop table */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="bg-amber-50 text-left text-xs uppercase tracking-wide text-amber-900/70">
                <tr>
                  <th className="p-3">{t("receiptNo")}</th>
                  <th className="p-3">{t("date")}</th>
                  <th className="p-3">{t("member")}</th>
                  <th className="p-3">{t("kulam")}</th>
                  <th className="p-3 text-right">{t("amount")}</th>
                  <th className="p-3">{t("mode")}</th>
                  <th className="p-3">By</th>
                  {profile?.role === "super" && <th className="p-3" />}
                </tr>
              </thead>
              <tbody>
                {list.slice(0, limit).map((r, i) => (
                  <motion.tr
                    key={r.id}
                    {...hoverParent}
                    initial={{ opacity: 0 }}
                    variants={{ rest: { opacity: 1, transition: { delay: Math.min(i, 20) * 0.015 } }, hover: { opacity: 1 } }}
                    style={{ boxShadow: `inset 4px 0 0 ${modeOf(r.mode).c}` }}
                    className="border-t border-amber-100 hover:bg-amber-50/60">
                    <td className="p-3 font-bold text-maroon-800">{r.receipt_no}</td>
                    <td className="p-3">{fmtDate(r.paid_on)}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <CallButton phone={r.member_phone} name={r.member_name} size={30} />
                        <div>
                          <Link href={`/members/${r.member_id}`} className="font-semibold text-maroon-900 hover:underline">{r.member_name}</Link>
                          <div className="text-xs text-amber-900/50">{r.ref_number}{r.ref_name ? ` · ${r.ref_name}` : ""}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 text-amber-900/70">{r.kulam_name}</td>
                    <td className="p-3 text-right font-display text-base font-extrabold text-emerald-700">{rupees(r.amount)}</td>
                    <td className="p-3"><ModePill mode={r.mode} /></td>
                    <td className="p-3 text-xs text-amber-900/60">{r.collector_name}</td>
                    {profile?.role === "super" && (
                      <td className="p-3"><button onClick={() => setEdit(r)} className="rounded-full p-1.5 text-maroon-700 hover:bg-amber-100" aria-label="edit"><AnimIcon anim="wave"><Pencil size={16} /></AnimIcon></button></td>
                    )}
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.length > limit && (
            <ShowMore shown={limit} total={list.length} step={PAGE} onShow={setLimit} />
          )}
        </>
      )}
      </div>
      <ReceiptEditor payment={edit} book={book} onClose={() => setEdit(null)} onSaved={() => setTick((x) => x + 1)} />
    </>
  );
}

function Sum({ icon, label, value, strong, tone, anim }: { icon: React.ReactNode; label: string; value: number; strong?: boolean; tone: string; anim: AnimName }) {
  return (
    <motion.div
      {...hoverParent}
      variants={{ rest: { y: 0 }, hover: { y: -3 } }}
      className={`rounded-2xl p-3 sm:p-4 ${strong ? "temple-gradient text-white shadow-lg" : "card"}`}
      style={{ perspective: 200 }}
    >
      <div className={`flex items-center gap-2 text-xs ${strong ? "text-white/75" : "text-amber-900/60"}`}>
        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br ${tone} text-white shadow`}>
          <AnimIcon anim={anim}>{icon}</AnimIcon>
        </span>
        {label}
      </div>
      <div className={`money mt-1 font-display text-base font-extrabold sm:text-xl ${strong ? "text-gold-300" : "text-maroon-900"}`}>{rupees(value)}</div>
    </motion.div>
  );
}
