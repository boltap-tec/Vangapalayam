"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Banknote, CreditCard, HeartHandshake, MessageCircle, Plus, QrCode, Trash2 } from "lucide-react";
import { AnimIcon, NAV_STYLE, hoverParent, type AnimName } from "@/components/AnimIcon";
import { MODE, ModePill, modeOf } from "@/components/PayMode";
import { useApp } from "@/components/Providers";
import { WithCall } from "@/components/CallButton";
import { Empty, ListSkeleton, Modal, PageHeader, Segmented, fadeUp, stagger } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { donationMessage, loadMsgTemplates, whatsappUrl, openExternal } from "@/lib/data";
import { normalizePhone } from "@/lib/auth-utils";
import { fmtDate, rupees, todayISO } from "@/lib/format";
import type { Donation } from "@/lib/types";

export default function DonationsPage() {
  const { t, profile, toast } = useApp();
  const [rows, setRows] = useState<Donation[] | null>(null);
  const [open, setOpen] = useState(false);
  const canAdd = profile?.role === "super" || profile?.role === "admin";

  const load = () =>
    supabase().from("donations").select("*").order("paid_on", { ascending: false }).order("receipt_no", { ascending: false }).then(({ data }) => setRows((data || []) as Donation[]));
  const [, setTpl] = useState(0);
  useEffect(() => {
    load();
    loadMsgTemplates().then(() => setTpl(1)); // WhatsApp links use the wording from /settings
  }, []);

  async function remove(d: Donation) {
    if (!confirm(`#${d.receipt_no} ${d.name} – ${t("delete")}?`)) return;
    const { error } = await supabase().from("donations").delete().eq("id", d.id);
    if (error) return toast(error.message, "error");
    load();
  }

  const total = (rows || []).reduce((a, d) => a + Number(d.amount), 0);
  const byMode = (m: string) => (rows || []).filter((d) => d.mode === m).reduce((a, d) => a + Number(d.amount), 0);
  const heart = NAV_STYLE["/donations"];

  return (
    <>
      <PageHeader
        title={t("donations")}
        subtitle={rows ? `${rows.length} · ${rupees(total)}` : t("loading")}
        actions={
          canAdd && (
            <motion.button {...hoverParent} onClick={() => setOpen(true)} className="btn btn-primary !py-2 text-sm">
              <AnimIcon anim="spin"><Plus size={16} /></AnimIcon> {t("addDonation")}
            </motion.button>
          )
        }
      />
      {!rows ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <Empty text={t("noResults")} />
      ) : (
        <>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Sum icon={<HeartHandshake size={18} />} anim="beat" style={{ background: `linear-gradient(135deg, ${heart.c}, ${heart.d})` }} label="Total" value={total} strong />
          <Sum icon={<Banknote size={18} />} anim={MODE.Cash.a} tone={MODE.Cash.tone} label="Cash" value={byMode("Cash")} />
          <Sum icon={<CreditCard size={18} />} anim={MODE.Account.a} tone={MODE.Account.tone} label="Account" value={byMode("Account")} />
          <Sum icon={<QrCode size={18} />} anim={MODE.UPI.a} tone={MODE.UPI.tone} label="UPI" value={byMode("UPI")} />
        </div>
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-3 md:grid-cols-2">
          {rows.map((d) => (
            <motion.div key={d.id} variants={fadeUp} className="card relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
              <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: `linear-gradient(180deg, ${modeOf(d.mode).c}, ${modeOf(d.mode).c}55)` }} />
              <motion.div {...hoverParent} className="flex items-center gap-2.5 p-3 pl-4 sm:gap-3 sm:p-4 sm:pl-5" style={{ perspective: 200 }}>
              <WithCall phone={d.phone} name={d.name} size={48}>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow" style={{ background: `linear-gradient(135deg, ${heart.c}, ${heart.d})` }}>
                  <AnimIcon href="/donations"><HeartHandshake size={22} /></AnimIcon>
                </div>
              </WithCall>
              <div className="min-w-0 flex-1 pl-1">
                <div className="truncate font-bold text-maroon-900">{d.name}</div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-amber-900/55">#{d.receipt_no} · {fmtDate(d.paid_on)} <ModePill mode={d.mode} /></div>
              </div>
              <div className="money shrink-0 font-display text-base font-extrabold text-emerald-700 sm:text-lg">{rupees(d.amount)}</div>
              {d.phone && (
                <a href={whatsappUrl(d.phone, donationMessage(d))} target="_blank" className="shrink-0 rounded-full p-1.5 text-emerald-600 hover:bg-emerald-50" aria-label="whatsapp">
                  <AnimIcon href="/questions"><MessageCircle size={18} /></AnimIcon>
                </a>
              )}
              {profile?.role === "super" && (
                <button onClick={() => remove(d)} className="shrink-0 rounded-full p-1.5 text-red-600 hover:bg-red-50" aria-label="delete">
                  <AnimIcon anim="shake"><Trash2 size={16} /></AnimIcon>
                </button>
              )}
              </motion.div>
            </motion.div>
          ))}
        </motion.div>
        </>
      )}
      <AddDonation open={open} onClose={() => setOpen(false)} onSaved={load} />
    </>
  );
}

function AddDonation({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { t, toast, profile } = useApp();
  const [f, setF] = useState({ receipt_no: "", name: "", phone: "", paid_on: todayISO(), amount: "", mode: "Cash" as Donation["mode"], remarks: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) supabase().rpc("next_donation_no").then(({ data }) => typeof data === "number" && setF((x) => ({ ...x, receipt_no: String(data) })));
  }, [open]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const phone = f.phone ? normalizePhone(f.phone) : null;
    if (f.phone && !phone) return toast("Mobile number?", "error");
    setBusy(true);
    const row = { receipt_no: Number(f.receipt_no), name: f.name.trim(), phone, paid_on: f.paid_on, amount: Number(f.amount), mode: f.mode, remarks: f.remarks || null, collected_by: profile?.user_id };
    const { error } = await supabase().from("donations").insert(row);
    setBusy(false);
    if (error) return toast(error.message.includes("duplicate") ? t("receiptExists") : error.message, "error");
    toast(t("saved"));
    if (phone) openExternal(whatsappUrl(phone, donationMessage(row, await loadMsgTemplates())));
    setF({ receipt_no: "", name: "", phone: "", paid_on: todayISO(), amount: "", mode: "Cash", remarks: "" });
    onSaved();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={t("addDonation")}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">{t("receiptNo")}</label>
            <input className="input" inputMode="numeric" value={f.receipt_no} onChange={(e) => setF({ ...f, receipt_no: e.target.value })} required />
          </div>
          <div>
            <label className="label">{t("date")}</label>
            <input className="input" type="date" value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="label">{t("donor")}</label>
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        </div>
        <div>
          <label className="label">{t("phone")}</label>
          <input className="input" inputMode="numeric" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </div>
        <div>
          <label className="label">{t("amount")}</label>
          <input className="input font-display text-xl font-bold" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, "") })} required />
        </div>
        <Segmented value={f.mode} onChange={(v) => setF({ ...f, mode: v })} options={[{ value: "Cash", label: "Cash" }, { value: "Account", label: "Account" }, { value: "UPI", label: "UPI" }]} />
        <div>
          <label className="label">{t("remarks")}</label>
          <input className="input" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} />
        </div>
        <button className="btn btn-primary w-full" disabled={busy}>{t("save")}</button>
      </form>
    </Modal>
  );
}

function Sum({ icon, label, value, strong, tone, style, anim }: { icon: React.ReactNode; label: string; value: number; strong?: boolean; tone?: string; style?: React.CSSProperties; anim: AnimName }) {
  return (
    <motion.div
      {...hoverParent}
      variants={{ rest: { y: 0 }, hover: { y: -3 } }}
      className={`rounded-2xl p-3 sm:p-4 ${strong ? "temple-gradient text-white shadow-lg" : "card"}`}
      style={{ perspective: 200 }}
    >
      <div className={`flex items-center gap-2 text-xs ${strong ? "text-white/75" : "text-amber-900/60"}`}>
        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-white shadow ${tone ? `bg-gradient-to-br ${tone}` : ""}`} style={style}>
          <AnimIcon anim={anim}>{icon}</AnimIcon>
        </span>
        {label}
      </div>
      <div className={`money mt-1 font-display text-base font-extrabold sm:text-xl ${strong ? "text-gold-300" : "text-maroon-900"}`}>{rupees(value)}</div>
    </motion.div>
  );
}
