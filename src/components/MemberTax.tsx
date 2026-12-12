"use client";

import { motion } from "framer-motion";
import { Camera, History, MessageCircle, Pencil, Phone, ReceiptText } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { Bar, CountUp, fadeUp, stagger } from "./ui";
import { useApp } from "./Providers";
import { LateMarker, TheettuBadge } from "./Life";
import type { MemberSummary, PaymentDetail } from "@/lib/types";
import { fmtDate, pct, rupees } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { bankDetails, taxMessage, whatsappUrl, type Book, openExternal } from "@/lib/data";

/** Square-crop and shrink a photo before upload so it loads fast on phones. */
async function resizeImage(file: File, size = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  return new Promise((res) => canvas.toBlob((b) => res(b!), "image/jpeg", 0.85));
}

export function MemberHero({
  m,
  canChangePhoto,
  onPhotoChanged,
}: {
  m: MemberSummary;
  canChangePhoto: boolean;
  onPhotoChanged?: (path: string) => void;
}) {
  const { t, toast } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [ver, setVer] = useState<number | null>(null);
  const p = pct(Number(m.new_paid), Number(m.new_tax));
  const hasOld = Number(m.old_tax) > 0;

  async function upload(f: File) {
    setBusy(true);
    try {
      const blob = await resizeImage(f);
      const path = `members/${m.id}/photo.jpg`;
      const sb = supabase();
      const { error } = await sb.storage.from("photos").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      const { error: e2 } = await sb.from("members").update({ photo_path: path }).eq("id", m.id);
      if (e2) throw e2;
      setVer(Date.now());
      onPhotoChanged?.(path);
      toast(t("saved"));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="temple-gradient relative overflow-hidden rounded-3xl p-4 text-white shadow-xl sm:p-6">
      <div
        className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full opacity-20"
        style={{ background: "repeating-conic-gradient(rgba(252,211,77,0.7) 0deg 6deg, transparent 6deg 18deg)" }}
      />
      <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <div className="relative">
          <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 14 }}>
            <Avatar name={m.name} path={m.photo_path} size={120} version={ver} />
          </motion.div>
          {canChangePhoto && (
            <>
              <button
                onClick={() => input.current?.click()}
                disabled={busy}
                className="absolute bottom-1 right-1 flex h-10 w-10 items-center justify-center rounded-full bg-gold-400 text-maroon-900 shadow-lg ring-4 ring-maroon-700"
                aria-label={t("changePhoto")}
              >
                {busy ? (
                  <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} className="h-4 w-4 rounded-full border-2 border-maroon-900/30 border-t-maroon-900" />
                ) : (
                  <Camera size={18} />
                )}
              </button>
              <input
                ref={input}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
            </>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-gold-300">{m.ref_number} · {m.kulam_name}</div>
          <div className="mt-1 flex flex-wrap gap-1"><TheettuBadge memberId={m.id} kulamId={m.kulam_id} /><LateMarker memberId={m.id} /></div>
          <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{m.name}</h2>
          {m.ref_name && <p className="text-white/75">{m.ref_name}</p>}
          {m.phone && (
            <a
              href={`tel:+91${m.phone}`}
              className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/15 py-1 pl-1 pr-4 text-sm font-semibold tracking-wide text-white transition hover:bg-white/25 active:scale-95"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 shadow">
                <Phone size={16} />
              </span>
              {m.phone}
            </a>
          )}
        </div>
      </div>
      {/* New (current) tax ledger */}
      <div className="relative mt-6 rounded-2xl bg-white/5 p-3 ring-1 ring-white/15">
        <div className="mb-2 text-left text-xs font-bold tracking-wide text-gold-300">🪔 {t("newTax")}</div>
        <div className="grid grid-cols-3 gap-1.5 text-center sm:gap-2">
          <Stat label={t("newTax")} value={Number(m.new_tax)} />
          <Stat label={t("paid")} value={Number(m.new_paid)} />
          <Stat label={t("pending")} value={Number(m.new_pending)} highlight />
        </div>
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-white/75">
            <span>{t("progress")}</span>
            <span className="font-bold text-gold-300">{p}%</span>
          </div>
          <Bar value={p} className="!bg-white/15" />
        </div>
      </div>
      {/* Old tax: its own ledger, never mixed with the new tax */}
      {hasOld && (
        <div className="relative mt-3 rounded-2xl border border-dashed border-amber-300/60 bg-amber-950/20 p-3">
          <div className="mb-2 text-left text-xs font-bold tracking-wide text-amber-200">🕰️ {t("oldTaxBook")}</div>
          <div className="grid grid-cols-3 gap-1.5 text-center sm:gap-2">
            <Stat label={t("oldTax")} value={Number(m.old_tax)} />
            <Stat label={t("paid")} value={Number(m.old_paid)} />
            <Stat label={t("pending")} value={Number(m.old_pending)} old />
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, highlight, old }: { label: string; value: number; highlight?: boolean; old?: boolean }) {
  const hi = highlight || old;
  return (
    <div className={`rounded-2xl px-1.5 py-2.5 sm:p-3 ${highlight ? "bg-gold-400 text-maroon-900" : old ? "bg-amber-200 text-amber-950" : "bg-white/10"}`}>
      <div className={`text-[11px] ${hi ? "text-maroon-800" : "text-white/70"}`}>{label}</div>
      <div className="money font-display text-[13px] font-extrabold sm:text-xl">
        <CountUp value={value} />
      </div>
    </div>
  );
}

export function PaymentTimeline({
  payments,
  book = "new",
  onEdit,
}: {
  payments: PaymentDetail[];
  book?: Book;
  onEdit?: (p: PaymentDetail) => void;
}) {
  const { t } = useApp();
  const old = book === "old";
  if (!payments.length)
    return <div className="card p-6 text-center text-amber-900/60">{old ? "🕰️" : "🪔"} {t("noPayments")}</div>;
  return (
    <motion.ol variants={stagger} initial="hidden" animate="show" className={`relative space-y-3 border-l-2 border-dashed pl-6 ${old ? "border-amber-400" : "border-saffron-300"}`}>
      {payments.map((p) => (
        <motion.li key={p.id} variants={fadeUp} className="relative">
          <span className={`absolute -left-[33px] top-4 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-cream ${old ? "bg-amber-500" : "bg-gradient-to-br from-gold-400 to-saffron-600"}`} />
          <div className={`card flex items-center justify-between gap-3 p-4 ${old ? "!bg-amber-50/80" : ""}`}>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-semibold text-maroon-800">
                {old ? <History size={16} className="text-amber-600" /> : <ReceiptText size={16} className="text-saffron-600" />} #{p.receipt_no}
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{p.mode}</span>
              </div>
              <div className="mt-0.5 text-sm text-amber-900/60">{fmtDate(p.paid_on)}{p.collector_name ? ` · ${p.collector_name}` : ""}</div>
            </div>
            <div className={`font-display text-xl font-extrabold ${old ? "text-amber-700" : "text-emerald-700"}`}>{rupees(p.amount)}</div>
            {onEdit && (
              <button onClick={() => onEdit(p)} className="rounded-full p-2 text-maroon-700 hover:bg-amber-100" aria-label="edit">
                <Pencil size={18} />
              </button>
            )}
          </div>
        </motion.li>
      ))}
    </motion.ol>
  );
}

/** Two separate receipt ledgers: current (new) tax, and old tax with its own receipt numbers. */
export function TaxLedgers({
  m,
  news,
  olds,
  onEdit,
}: {
  m: MemberSummary;
  news: PaymentDetail[];
  olds: PaymentDetail[];
  onEdit?: (p: PaymentDetail, book: Book) => void;
}) {
  const { t } = useApp();
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-3 flex items-center gap-2 font-display text-xl font-bold text-maroon-800">
          🪔 {t("newReceipts")} <span className="text-sm font-semibold text-amber-900/50">({news.length})</span>
        </h3>
        <PaymentTimeline payments={news} onEdit={onEdit && ((p) => onEdit(p, "new"))} />
      </section>
      {(Number(m.old_tax) > 0 || olds.length > 0) && (
        <section className="rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50/40 p-4">
          <h3 className="mb-1 flex items-center gap-2 font-display text-xl font-bold text-amber-900">
            🕰️ {t("oldReceipts")} <span className="text-sm font-semibold text-amber-900/50">({olds.length})</span>
          </h3>
          <p className="mb-3 text-xs text-amber-800/70">{t("oldNumbering")}</p>
          <PaymentTimeline payments={olds} book="old" onEdit={onEdit && ((p) => onEdit(p, "old"))} />
        </section>
      )}
    </div>
  );
}

export function ContactButtons({ m, payments, oldPayments = [] }: { m: MemberSummary; payments: PaymentDetail[]; oldPayments?: PaymentDetail[] }) {
  const { t } = useApp();
  if (!m.phone) return null;
  async function wa() {
    const bank = await bankDetails();
    openExternal(whatsappUrl(m.phone, taxMessage(m, payments, bank, undefined, oldPayments)));
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      <a href={`tel:+91${m.phone}`} className="btn btn-ghost">
        <Phone size={18} /> {t("call")}
      </a>
      <button onClick={wa} className="btn bg-emerald-600 text-white shadow-lg shadow-emerald-600/30">
        <MessageCircle size={18} /> WhatsApp
      </button>
    </div>
  );
}
