"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Modal, Segmented } from "./ui";
import { useApp } from "./Providers";
import { supabase } from "@/lib/supabase";
import type { PaymentDetail } from "@/lib/types";
import { BOOK_TABLE, type Book } from "@/lib/data";

/** Super-user only: correct or delete a saved receipt (every change is audit-logged). */
export function ReceiptEditor({
  payment,
  book = "new",
  onClose,
  onSaved,
}: {
  payment: PaymentDetail | null;
  book?: Book;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, toast } = useApp();
  const [f, setF] = useState({ receipt_no: "", paid_on: "", amount: "", mode: "Cash" as PaymentDetail["mode"], remarks: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (payment)
      setF({ receipt_no: String(payment.receipt_no), paid_on: payment.paid_on, amount: String(payment.amount), mode: payment.mode, remarks: payment.remarks || "" });
  }, [payment]);

  if (!payment) return <Modal open={false} onClose={onClose}>{null}</Modal>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase()
      .from(BOOK_TABLE[book])
      .update({ receipt_no: Number(f.receipt_no), paid_on: f.paid_on, amount: Number(f.amount), mode: f.mode, remarks: f.remarks || null })
      .eq("id", payment!.id);
    setBusy(false);
    if (error) return toast(error.message.includes("duplicate") ? t("receiptExists") : error.message, "error");
    toast(t("saved"));
    onSaved();
    onClose();
  }

  async function remove() {
    if (!confirm(`#${payment!.receipt_no} ${payment!.member_name} – ₹${payment!.amount}\n${t("delete")}?`)) return;
    const { error } = await supabase().from(BOOK_TABLE[book]).delete().eq("id", payment!.id);
    if (error) return toast(error.message, "error");
    toast(t("saved"));
    onSaved();
    onClose();
  }

  return (
    <Modal open={!!payment} onClose={onClose} title={`${t("edit")} ${book === "old" ? t("oldBook") : t("newBook")} #${payment.receipt_no}`}>
      <p className="mb-3 text-sm text-amber-900/70">{payment.ref_number} · {payment.member_name}</p>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">{t("receiptNo")}</label>
            <input className="input" inputMode="numeric" value={f.receipt_no} onChange={(e) => setF({ ...f, receipt_no: e.target.value })} />
          </div>
          <div>
            <label className="label">{t("date")}</label>
            <input className="input" type="date" value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="label">{t("amount")}</label>
          <input className="input" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        </div>
        <Segmented value={f.mode} onChange={(v) => setF({ ...f, mode: v })} options={[{ value: "Cash", label: "Cash" }, { value: "Account", label: "Account" }, { value: "UPI", label: "UPI" }]} />
        <div>
          <label className="label">{t("remarks")}</label>
          <input className="input" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} />
        </div>
        <button className="btn btn-primary w-full" disabled={busy}>{t("save")}</button>
        <button type="button" onClick={remove} className="btn btn-danger w-full">
          <Trash2 size={16} /> {t("delete")}
        </button>
      </form>
    </Modal>
  );
}
