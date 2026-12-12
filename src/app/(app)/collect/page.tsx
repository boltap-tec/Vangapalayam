"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { playBell, playCelebration, playError, primeAudio } from "@/lib/sound";
import { Banknote, CheckCircle2, CreditCard, MessageCircle, MessageSquareText, QrCode, Search, X, Plus, AlertCircle } from "lucide-react";
import { useApp } from "@/components/Providers";
import { AvatarCall } from "@/components/CallButton";
import { Avatar } from "@/components/Avatar";
import { CountUp, ListSkeleton, PageHeader, Segmented } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { BOOK_TABLE, bankDetails, loadKulamMembers, loadPayments, taxMessage, whatsappUrl, type Book, openExternal, openSms, receiptSms, smsUrl } from "@/lib/data";
import { rupees, todayISO } from "@/lib/format";
import { canCollect, type Kulam, type MemberSummary, type PaymentDetail } from "@/lib/types";
import { makeMatcher } from "@/lib/search";

export default function CollectPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Collect />
    </Suspense>
  );
}

type Mode = "Cash" | "Account" | "UPI";

function Collect() {
  const { t, toast, profile } = useApp();
  const router = useRouter();
  const sp = useSearchParams();
  // Members of each kulam, loaded when that kulam is picked (not the whole village up front).
  const [byKulam, setByKulam] = useState<Record<number, MemberSummary[]>>({});
  const [kulams, setKulams] = useState<Kulam[]>([]);
  const [kulamId, setKulamId] = useState<number | null>(null);
  const [member, setMember] = useState<MemberSummary | null>(null);
  const [q, setQ] = useState("");
  const [receiptNo, setReceiptNo] = useState("");
  const [dupe, setDupe] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<Mode>("Cash");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [book, setBook] = useState<Book>(sp.get("book") === "old" ? "old" : "new");
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    if (profile && !canCollect(profile.role)) router.replace("/");
  }, [profile, router]);

  useEffect(() => {
    // Opened from a member's page: fetch just that member.
    const pre = sp.get("member");
    if (pre) {
      supabase()
        .from("member_summary")
        .select("*")
        .eq("id", pre)
        .maybeSingle()
        .then(({ data }) => {
          const m = data as MemberSummary | null;
          if (m) {
            setKulamId(m.kulam_id);
            setMember(m);
          }
        });
    }
    supabase().from("kulams").select("*").order("sort_order").then(({ data }) => setKulams((data || []) as Kulam[]));
  }, [sp]);

  const members = kulamId ? byKulam[kulamId] : undefined;
  useEffect(() => {
    if (!kulamId || byKulam[kulamId]) return;
    let on = true;
    loadKulamMembers(kulamId).then((ms) => on && setByKulam((b) => ({ ...b, [kulamId]: ms })));
    return () => {
      on = false;
    };
  }, [kulamId, byKulam]);

  const allowedKulams = useMemo(() => {
    if (!profile) return [];
    if (profile.role === "collector") return kulams.filter((k) => profile.kulam_ids.includes(k.id));
    return kulams;
  }, [kulams, profile]);

  useEffect(() => {
    if (allowedKulams.length === 1 && !kulamId) setKulamId(allowedKulams[0].id);
  }, [allowedKulams, kulamId]);

  // Suggest next receipt number for this kulam's receipt book
  // Old tax has its own receipt book with a separate number series
  useEffect(() => {
    if (!kulamId) return;
    const req = book === "old" ? supabase().rpc("next_old_receipt_no") : supabase().rpc("next_receipt_no", { k: kulamId });
    req.then(({ data }) => {
      if (typeof data === "number") setReceiptNo(String(data));
    });
  }, [kulamId, book]);

  // Live duplicate check
  useEffect(() => {
    const n = Number(receiptNo);
    if (!n) return setDupe(false);
    const h = setTimeout(async () => {
      const { data } = await supabase().rpc(book === "old" ? "old_receipt_exists" : "receipt_exists", { n });
      setDupe(data === true);
    }, 300);
    return () => clearTimeout(h);
  }, [receiptNo, book]);

  const results = useMemo(() => {
    if (!members) return [];
    const match = makeMatcher(q);
    return members
      .filter((m) => book === "new" || Number(m.old_tax) > 0)
      .filter((m) => match(m.name, m.ref_number, m.ref_name, m.phone));
  }, [members, q, book]);

  const isOld = book === "old";
  const amt = Number(amount) || 0;
  const pendingNow = member ? Number(isOld ? member.old_pending : member.new_pending) : 0;
  const pendingAfter = pendingNow - amt;

  async function save() {
    if (!member || !amt || !receiptNo || dupe || !profile) return;
    primeAudio(); // unlock sound while we still have the tap
    setBusy(true);
    const { data, error } = await supabase()
      .from(BOOK_TABLE[book])
      .insert({
        receipt_no: Number(receiptNo),
        member_id: member.id,
        paid_on: date,
        amount: amt,
        mode,
        remarks: remarks || null,
        collected_by: profile.user_id,
      })
      .select("id")
      .single();
    if (error) {
      setBusy(false);
      playError();
      return toast(error.message.includes("duplicate") ? t("receiptExists") : error.message, "error");
    }
    // Just the saved receipt and the member's new totals (not all their receipts).
    const [{ data: fresh }, { data: saved }] = await Promise.all([
      supabase().from("member_summary").select("*").eq("id", member.id).single(),
      supabase().from(book === "old" ? "old_payment_details" : "payment_details").select("*").eq("id", data.id).single(),
    ]);
    setBusy(false);
    const p = saved as PaymentDetail;
    const f = fresh as MemberSummary;
    const left = Number(book === "old" ? f.old_pending : f.new_pending);
    const cleared = pendingNow > 0 && left <= 0;
    setDone({ m: f, p, book, cleared });
    if (cleared) playCelebration();
    else playBell();
    setByKulam((b) => ({ ...b, [f.kulam_id]: (b[f.kulam_id] || []).map((x) => (x.id === f.id ? f : x)) }));
  }

  async function sendWa() {
    if (!done) return;
    const [bank, news, olds] = await Promise.all([
      bankDetails(),
      loadPayments({ memberId: done.m.id }, "new"),
      Number(done.m.old_tax) > 0 ? loadPayments({ memberId: done.m.id }, "old") : Promise.resolve([]),
    ]);
    openExternal(whatsappUrl(done.m.phone, taxMessage(done.m, news, bank, done.p, olds, done.book)));
  }

  function reset() {
    setDone(null);
    setMember(null);
    setAmount("");
    setRemarks("");
    setQ("");
    setReceiptNo((n) => String((Number(n) || 0) + 1));
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("collectFor")} />

      {/* Receipt book: new tax and old tax are separate books with separate numbers */}
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/70 p-1.5 ring-1 ring-amber-200">
        {(["new", "old"] as Book[]).map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => {
              setBook(b);
              setAmount("");
              if (b === "old" && member && Number(member.old_tax) <= 0) setMember(null);
            }}
            className={`relative rounded-xl px-3 py-3 text-sm font-bold transition ${book === b ? (b === "old" ? "text-amber-950" : "text-white") : "text-maroon-800"}`}
          >
            {book === b && (
              <motion.span layoutId="bookPill" className={`absolute inset-0 rounded-xl shadow ${b === "old" ? "bg-gradient-to-r from-amber-300 to-gold-400" : "bg-gradient-to-r from-saffron-500 to-maroon-600"}`} />
            )}
            <span className="relative">{b === "old" ? "🕰️ " + t("oldBook") : "🪔 " + t("newBook")}</span>
          </button>
        ))}
      </div>
      {isOld && <p className="-mt-2 mb-4 text-center text-xs font-semibold text-amber-800">{t("oldNumbering")}</p>}

      {/* 1. Kulam */}
      <Step n={1} title={t("kulam")}>
        <select
          className="input text-lg"
          value={kulamId ?? ""}
          onChange={(e) => {
            setKulamId(Number(e.target.value) || null);
            setMember(null);
          }}
        >
          <option value="">—</option>
          {allowedKulams.map((k) => (
            <option key={k.id} value={k.id}>{k.name}</option>
          ))}
        </select>
      </Step>

      {/* 2. Member */}
      {kulamId && (
        <Step n={2} title={t("member")}>
          <AnimatePresence mode="wait">
            {member ? (
              <motion.div key="sel" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-saffron-50 to-amber-50 p-3 ring-2 ring-saffron-300">
                <AvatarCall name={member.name} path={member.photo_path} phone={member.phone} size={56} />
                <div className="min-w-0 flex-1 pl-1">
                  <div className="truncate text-lg font-bold text-maroon-900">{member.name}</div>
                  <div className="text-xs text-amber-900/60">{member.ref_number}{member.ref_name ? ` · ${member.ref_name}` : ""}</div>
                  <div className="mt-0.5 text-sm">
                    {isOld ? t("oldPending") : t("newPending")}: <b className={pendingNow > 0 ? "text-red-600" : "text-emerald-700"}>{rupees(pendingNow)}</b>
                  </div>
                </div>
                <button onClick={() => setMember(null)} className="rounded-full p-2 hover:bg-white" aria-label="change">
                  <X size={20} />
                </button>
              </motion.div>
            ) : (
              <motion.div key="search" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="relative">
                  <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
                  <input autoFocus className="input !pl-11" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <div className="mt-2 max-h-80 space-y-1 overflow-y-auto rounded-2xl bg-white p-1 ring-1 ring-amber-100">
                  {!members && <ListSkeleton rows={4} />}
                  {results.slice(0, 60).map((m) => (
                    <button key={m.id} onClick={() => setMember(m)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-amber-50">
                      <Avatar name={m.name} path={m.photo_path} size={40} ring={false} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-maroon-900">{m.name}</div>
                        <div className="truncate text-xs text-amber-900/55">{m.ref_number}{m.ref_name ? ` · ${m.ref_name}` : ""}</div>
                      </div>
                      <span className={`text-sm font-bold ${Number(isOld ? m.old_pending : m.new_pending) > 0 ? "text-red-600" : "text-emerald-600"}`}>{rupees(isOld ? m.old_pending : m.new_pending)}</span>
                    </button>
                  ))}
                  {members && results.length === 0 && <p className="p-4 text-center text-sm text-amber-900/50">{t("noResults")}</p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Step>
      )}

      {/* 3. Details */}
      {member && (
        <Step n={3} title={t("amount")}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t("receiptNo")}</label>
                <input className={`input text-lg font-bold ${dupe ? "!border-red-400" : ""}`} inputMode="numeric" value={receiptNo} onChange={(e) => setReceiptNo(e.target.value.replace(/\D/g, ""))} />
              </div>
              <div>
                <label className="label">{t("date")}</label>
                <input className="input" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            {dupe && (
              <p className="flex items-center gap-1.5 text-sm text-red-600"><AlertCircle size={16} /> {t("receiptExists")}</p>
            )}
            <div>
              <label className="label">{t("amount")} · {isOld ? t("oldPending") : t("newPending")} {rupees(pendingNow)}</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-display text-2xl font-bold text-saffron-600">₹</span>
                <input className="input !pl-10 !py-4 font-display text-3xl font-extrabold text-maroon-900" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
                {[5000, 10000, 15000, 20000, 30000].map((v) => (
                  <button key={v} type="button" onClick={() => setAmount(String(v))} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 sm:px-4 sm:py-1.5 sm:text-sm ${amt === v ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}>
                    {rupees(v)}
                  </button>
                ))}
                {pendingNow > 0 && (
                  <button type="button" onClick={() => setAmount(String(pendingNow))} className="rounded-full bg-gold-400 px-3 py-1 text-xs font-bold sm:px-4 sm:py-1.5 sm:text-sm text-maroon-900">
                    {t("pending")} {rupees(pendingNow)}
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="label">{t("mode")}</label>
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: "Cash", label: "Cash", icon: <Banknote size={16} /> },
                  { value: "Account", label: "Account", icon: <CreditCard size={16} /> },
                  { value: "UPI", label: "UPI", icon: <QrCode size={16} /> },
                ]}
              />
            </div>
            <div>
              <label className="label">{t("remarks")}</label>
              <input className="input" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <motion.div layout className="flex items-center justify-between rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
              <span className="text-sm text-amber-900/70">{t("pendingAfter")} · {isOld ? t("oldTax") : t("newTax")}</span>
              <span className={`font-display text-xl font-extrabold ${pendingAfter > 0 ? "text-red-600" : "text-emerald-700"}`}>{rupees(pendingAfter)}</span>
            </motion.div>
            <button onClick={save} disabled={busy || !amt || !receiptNo || dupe} className="btn btn-primary w-full py-4 text-lg">
              {busy ? (
                <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <CheckCircle2 size={22} />
              )}
              {t("save")} {amt ? rupees(amt) : ""}
            </button>
          </div>
        </Step>
      )}

      <SuccessOverlay done={done} onWa={sendWa} onNew={reset} />
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card mb-4 p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-saffron-500 to-maroon-600 text-sm font-bold text-white">{n}</span>
        <h2 className="font-display text-lg font-bold text-maroon-800">{title}</h2>
      </div>
      {children}
    </motion.section>
  );
}

type Done = { m: MemberSummary; p: PaymentDetail; book: Book; cleared: boolean };

const PETALS = ["🌼", "🌸", "✨", "🌺"];

function SuccessOverlay({ done, onWa, onNew }: { done: Done | null; onWa: () => void; onNew: () => void }) {
  const { t } = useApp();
  const still = useReducedMotion();
  const petals = still ? 0 : done?.cleared ? 32 : 18;
  return (
    <AnimatePresence>
      {done && (
        <motion.div className="fixed inset-0 z-[95] flex items-center justify-center overflow-hidden bg-maroon-900/70 p-5 backdrop-blur" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {/* falling petals (more when the member is now fully paid) */}
          {Array.from({ length: petals }).map((_, i) => (
            <motion.span
              key={i}
              className="pointer-events-none absolute top-0 text-2xl"
              style={{ left: `${(i * 37) % 100}%` }}
              initial={{ y: -40, opacity: 0, rotate: 0 }}
              animate={{ y: "100vh", opacity: [0, 1, 1, 0], rotate: i % 2 ? 360 : -360, x: [0, i % 2 ? 24 : -24, 0] }}
              transition={{ duration: 2.6 + (i % 5) * 0.4, delay: (i % 8) * 0.12, ease: "easeIn" }}
            >
              {PETALS[i % (done.cleared ? 4 : 3)]}
            </motion.span>
          ))}
          <motion.div initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 15 }} className="relative w-full max-w-sm rounded-3xl bg-cream p-6 text-center shadow-2xl">
            <div className="relative mx-auto -mt-16 h-24 w-24">
              {/* gold ripples, like the bell's sound spreading */}
              {!still &&
                [0, 0.35, 0.7].map((d) => (
                  <motion.span
                    key={d}
                    className="absolute inset-0 rounded-full border-4 border-gold-400"
                    initial={{ scale: 1, opacity: 0.8 }}
                    animate={{ scale: 2.1, opacity: 0 }}
                    transition={{ duration: 1.4, delay: 0.2 + d, ease: "easeOut" }}
                  />
                ))}
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.1, type: "spring", damping: 10 }}
                className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-xl ring-8 ring-cream"
              >
                {/* tick that draws itself */}
                <svg viewBox="0 0 52 52" className="h-14 w-14" fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
                  <motion.path
                    d="M14 27 L23 36 L39 18"
                    initial={{ pathLength: still ? 1 : 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ delay: 0.35, duration: 0.45, ease: "easeOut" }}
                  />
                </svg>
              </motion.div>
            </div>
            <h3 className="mt-3 font-display text-2xl font-extrabold text-maroon-800">{t("receiptSaved")}</h3>
            <p className="mt-1 text-amber-900/70">{done.book === "old" ? t("oldBook") : t("newBook")} #{done.p.receipt_no} · {done.m.name}</p>
            <div className="my-4 font-display text-4xl font-extrabold text-emerald-700">
              <CountUp value={Number(done.p.amount)} />
            </div>
            {done.cleared && (
              <motion.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: [0.6, 1.08, 1], opacity: 1 }}
                transition={{ delay: 0.6, duration: 0.6 }}
                className="mx-auto -mt-1 mb-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-gold-300 to-saffron-400 px-4 py-1.5 text-sm font-extrabold text-maroon-900 shadow-lg shadow-saffron-500/40"
              >
                🎉 {t("fullyPaid")}
              </motion.div>
            )}
            <div className="mb-5 space-y-1 rounded-2xl bg-amber-50 p-3 text-sm">
              <div>
                {t("newPending")}: <b className={Number(done.m.new_pending) > 0 ? "text-red-600" : "text-emerald-700"}>{rupees(done.m.new_pending)}</b>
              </div>
              {Number(done.m.old_tax) > 0 && (
                <div>
                  {t("oldPending")}: <b className={Number(done.m.old_pending) > 0 ? "text-amber-700" : "text-emerald-700"}>{rupees(done.m.old_pending)}</b>
                </div>
              )}
            </div>
            {done.m.phone ? (
              <div className="mb-3 grid grid-cols-2 gap-2">
                <button onClick={onWa} className="btn bg-emerald-600 py-3.5 text-white shadow-lg shadow-emerald-600/30">
                  <MessageCircle size={20} /> WhatsApp
                </button>
                <button onClick={() => openSms(smsUrl(done.m.phone, receiptSms(done.m, done.p, done.book)))} className="btn bg-sky-600 py-3.5 text-white shadow-lg shadow-sky-600/30">
                  <MessageSquareText size={20} /> SMS
                </button>
              </div>
            ) : (
              <p className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900/70">📵 {t("noPhone")}</p>
            )}
            <button onClick={onNew} className="btn btn-ghost w-full">
              <Plus size={18} /> {t("newReceipt")}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
