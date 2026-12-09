"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { HeartHandshake, MessageCircle, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/Providers";
import { WithCall } from "@/components/CallButton";
import { Empty, ListSkeleton, Modal, PageHeader, Segmented, fadeUp, stagger } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { donationMessage, whatsappUrl, openExternal } from "@/lib/data";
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
  useEffect(() => {
    load();
  }, []);

  async function remove(d: Donation) {
    if (!confirm(`#${d.receipt_no} ${d.name} – ${t("delete")}?`)) return;
    const { error } = await supabase().from("donations").delete().eq("id", d.id);
    if (error) return toast(error.message, "error");
    load();
  }

  const total = (rows || []).reduce((a, d) => a + Number(d.amount), 0);

  return (
    <>
      <PageHeader
        title={t("donations")}
        subtitle={rows ? `${rows.length} · ${rupees(total)}` : t("loading")}
        actions={
          canAdd && (
            <button onClick={() => setOpen(true)} className="btn btn-primary !py-2 text-sm">
              <Plus size={16} /> {t("addDonation")}
            </button>
          )
        }
      />
      {!rows ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <Empty text={t("noResults")} />
      ) : (
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-3 md:grid-cols-2">
          {rows.map((d) => (
            <motion.div key={d.id} variants={fadeUp} className="card flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
              <WithCall phone={d.phone} name={d.name} size={48}>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-400 to-maroon-600 text-white shadow">
                  <HeartHandshake size={22} />
                </div>
              </WithCall>
              <div className="min-w-0 flex-1 pl-1">
                <div className="truncate font-bold text-maroon-900">{d.name}</div>
                <div className="text-xs text-amber-900/55">#{d.receipt_no} · {fmtDate(d.paid_on)} · {d.mode}</div>
              </div>
              <div className="money shrink-0 font-display text-base font-extrabold text-emerald-700 sm:text-lg">{rupees(d.amount)}</div>
              {d.phone && (
                <a href={whatsappUrl(d.phone, donationMessage(d))} target="_blank" className="shrink-0 rounded-full p-1.5 text-emerald-600 hover:bg-emerald-50" aria-label="whatsapp">
                  <MessageCircle size={18} />
                </a>
              )}
              {profile?.role === "super" && (
                <button onClick={() => remove(d)} className="shrink-0 rounded-full p-1.5 text-red-600 hover:bg-red-50" aria-label="delete">
                  <Trash2 size={16} />
                </button>
              )}
            </motion.div>
          ))}
        </motion.div>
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
    if (phone) openExternal(whatsappUrl(phone, donationMessage(row)));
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
