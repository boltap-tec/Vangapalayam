"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, IndianRupee, MessageCircle, Pencil, Phone, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { Avatar } from "@/components/Avatar";
import { useApp } from "@/components/Providers";
import { ContactButtons, MemberHero, PaymentTimeline } from "@/components/MemberTax";
import { ListSkeleton, Modal } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { loadPayments } from "@/lib/data";
import { normalizePhone } from "@/lib/auth-utils";
import { fmtDate, rupees } from "@/lib/format";
import { canCollect, type DirectoryMember, type MemberSummary, type PaymentDetail } from "@/lib/types";
import { ReceiptEditor } from "@/components/ReceiptEditor";

export default function MemberPage() {
  const { id } = useParams<{ id: string }>();
  const { t, profile } = useApp();
  const [m, setM] = useState<MemberSummary | null>(null);
  const [dir, setDir] = useState<DirectoryMember | null>(null);
  const [missing, setMissing] = useState(false);
  const [pays, setPays] = useState<PaymentDetail[]>([]);
  const [editing, setEditing] = useState(false);
  const [editPay, setEditPay] = useState<PaymentDetail | null>(null);
  const role = profile?.role;

  const load = useCallback(async () => {
    const { data } = await supabase().from("member_summary").select("*").eq("id", id).maybeSingle();
    if (data) {
      setM(data as MemberSummary);
      setPays(await loadPayments({ memberId: id }));
      return;
    }
    // Not allowed to see this member's tax: show the public contact card instead.
    const { data: d } = await supabase().from("member_directory").select("*").eq("id", id).maybeSingle();
    if (d) setDir(d as DirectoryMember);
    else setMissing(true);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (dir) return <ContactCard d={dir} />;
  if (missing) return <p className="card p-8 text-center text-amber-900/60">🪔 {t("noResults")}</p>;
  if (!m) return <ListSkeleton rows={4} />;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <Link href="/members" className="flex items-center gap-1 font-semibold text-maroon-700">
          <ArrowLeft size={18} /> {t("members")}
        </Link>
        {(role === "super" || role === "admin") && (
          <button onClick={() => setEditing(true)} className="btn btn-ghost !py-2 text-sm">
            <Pencil size={16} /> {t("edit")}
          </button>
        )}
      </div>

      <MemberHero m={m} canChangePhoto={role === "super" || role === "admin" || m.phone === profile?.phone} onPhotoChanged={load} />

      <div className="grid gap-3 sm:grid-cols-2">
        <ContactButtons m={m} payments={pays} />
      </div>
      {canCollect(role) && (
        <Link href={`/collect?member=${m.id}`} className="btn btn-primary w-full py-4 text-lg">
          <IndianRupee size={20} /> {t("collectFor")}
        </Link>
      )}

      <h3 className="pt-2 font-display text-xl font-bold text-maroon-800">{t("paymentHistory")}</h3>
      {role === "super" ? (
        <div className="space-y-2">
          {pays.length === 0 && <PaymentTimeline payments={[]} />}
          {pays.map((p) => (
            <div key={p.id} className="card flex items-center gap-3 p-4">
              <div className="flex-1">
                <div className="font-semibold text-maroon-800">#{p.receipt_no} · {p.mode}</div>
                <div className="text-sm text-amber-900/60">{fmtDate(p.paid_on)}{p.collector_name ? ` · ${p.collector_name}` : ""}</div>
              </div>
              <div className="font-display text-lg font-extrabold text-emerald-700">{rupees(p.amount)}</div>
              <button onClick={() => setEditPay(p)} className="rounded-full p-2 text-maroon-700 hover:bg-amber-100" aria-label="edit">
                <Pencil size={18} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <PaymentTimeline payments={pays} />
      )}

      <EditMember open={editing} onClose={() => setEditing(false)} m={m} onSaved={load} />
      <ReceiptEditor payment={editPay} onClose={() => setEditPay(null)} onSaved={load} />
    </div>
  );
}

function EditMember({ open, onClose, m, onSaved }: { open: boolean; onClose: () => void; m: MemberSummary; onSaved: () => void }) {
  const { t, toast, profile } = useApp();
  const [f, setF] = useState({ name: m.name, ref_name: m.ref_name || "", phone: m.phone || "", remarks: m.remarks || "", old_tax: String(m.old_tax), new_tax: String(m.new_tax) });
  const [busy, setBusy] = useState(false);
  const isSuper = profile?.role === "super";
  useEffect(() => {
    setF({ name: m.name, ref_name: m.ref_name || "", phone: m.phone || "", remarks: m.remarks || "", old_tax: String(m.old_tax), new_tax: String(m.new_tax) });
  }, [m]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const p = f.phone ? normalizePhone(f.phone) : null;
    if (f.phone && !p) return toast("Mobile number?", "error");
    setBusy(true);
    const patch: Record<string, unknown> = { name: f.name.trim(), ref_name: f.ref_name.trim() || null, phone: p, remarks: f.remarks.trim() || null };
    if (isSuper) {
      patch.old_tax = Number(f.old_tax) || 0;
      patch.new_tax = Number(f.new_tax) || 0;
    }
    const { error } = await supabase().from("members").update(patch).eq("id", m.id);
    if (!error && p && p !== m.phone) {
      const { data: s } = await supabase().auth.getSession();
      await fetch("/api/admin/users", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token}` },
        body: JSON.stringify({ action: "ensure", phone: p, display_name: f.name.trim() }),
      }).catch(() => null);
    }
    setBusy(false);
    if (error) return toast(error.message, "error");
    toast(t("saved"));
    onSaved();
    onClose();
  }

  async function remove() {
    if (!confirm(`${m.ref_number} ${m.name} — ${t("delete")}?`)) return;
    const { error } = await supabase().from("members").update({ active: false }).eq("id", m.id);
    if (error) return toast(error.message, "error");
    toast(t("saved"));
    onSaved();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={`${t("edit")} · ${m.ref_number}`}>
      <form onSubmit={save} className="space-y-3">
        <Field label={t("name")} value={f.name} onChange={(v) => setF({ ...f, name: v })} />
        <Field label={t("refName")} value={f.ref_name} onChange={(v) => setF({ ...f, ref_name: v })} />
        <Field label={t("phone")} value={f.phone} onChange={(v) => setF({ ...f, phone: v })} numeric />
        <Field label={t("remarks")} value={f.remarks} onChange={(v) => setF({ ...f, remarks: v })} />
        {isSuper && (
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-saffron-50 p-3">
            <Field label={t("oldTax")} value={f.old_tax} onChange={(v) => setF({ ...f, old_tax: v })} numeric />
            <Field label={t("newTax")} value={f.new_tax} onChange={(v) => setF({ ...f, new_tax: v })} numeric />
          </div>
        )}
        <button className="btn btn-primary w-full" disabled={busy}>{t("save")}</button>
        {isSuper && (
          <button type="button" onClick={remove} className="btn btn-danger w-full">
            <Trash2 size={16} /> {m.active ? "Mark inactive" : "Inactive"}
          </button>
        )}
      </form>
    </Modal>
  );
}

function Field({ label, value, onChange, numeric }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input className="input" inputMode={numeric ? "numeric" : undefined} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function ContactCard({ d }: { d: DirectoryMember }) {
  const { t } = useApp();
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/members" className="flex items-center gap-1 font-semibold text-maroon-700">
        <ArrowLeft size={18} /> {t("members")}
      </Link>
      <div className="temple-gradient relative overflow-hidden rounded-3xl p-8 text-center text-white shadow-xl">
        <div
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full opacity-20"
          style={{ background: "repeating-conic-gradient(rgba(252,211,77,0.7) 0deg 6deg, transparent 6deg 18deg)" }}
        />
        <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 14 }} className="relative mx-auto w-fit">
          <Avatar name={d.name} path={d.photo_path} size={140} />
        </motion.div>
        <div className="relative mt-4 inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-gold-300">
          {d.ref_number} · {d.kulam_name}
        </div>
        <h2 className="relative mt-2 font-display text-3xl font-extrabold">{d.name}</h2>
        {d.ref_name && <p className="relative text-white/75">{d.ref_name}</p>}
        {d.phone && <p className="relative mt-2 text-lg tracking-wider text-white/90">📞 {d.phone}</p>}
      </div>
      {d.phone && (
        <div className="grid grid-cols-2 gap-3">
          <a href={`tel:+91${d.phone}`} className="btn bg-gradient-to-br from-emerald-400 to-emerald-600 py-4 text-lg text-white shadow-lg shadow-emerald-600/30">
            <Phone size={20} /> {t("call")}
          </a>
          <a href={`https://wa.me/91${d.phone}`} target="_blank" className="btn btn-ghost py-4 text-lg">
            <MessageCircle size={20} /> WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}
