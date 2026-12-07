"use client";

import { motion } from "framer-motion";
import { Camera, MessageCircle, Phone, ReceiptText } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar } from "./Avatar";
import { Bar, CountUp, fadeUp, stagger } from "./ui";
import { useApp } from "./Providers";
import type { MemberSummary, PaymentDetail } from "@/lib/types";
import { fmtDate, pct, rupees } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { bankDetails, taxMessage, whatsappUrl } from "@/lib/data";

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
  const total = Number(m.old_tax) + Number(m.new_tax);
  const p = pct(Number(m.paid_tax), total);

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
    <div className="temple-gradient relative overflow-hidden rounded-3xl p-6 text-white shadow-xl">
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
          <h2 className="mt-1 font-display text-3xl font-extrabold">{m.name}</h2>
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
      <div className="relative mt-6 grid grid-cols-2 gap-2 text-center">
        <Stat label={t("oldTax")} value={Number(m.old_tax)} />
        <Stat label={t("newTax")} value={Number(m.new_tax)} />
      </div>
      <div className="relative mt-2 grid grid-cols-3 gap-2 text-center">
        <Stat label={t("totalTax")} value={total} />
        <Stat label={t("paid")} value={Number(m.paid_tax)} />
        <Stat label={t("pending")} value={Number(m.pending_tax)} highlight />
      </div>
      <div className="relative mt-4">
        <div className="mb-1 flex justify-between text-xs text-white/75">
          <span>{t("progress")}</span>
          <span className="font-bold text-gold-300">{p}%</span>
        </div>
        <Bar value={p} className="!bg-white/15" />
      </div>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ${highlight ? "bg-gold-400 text-maroon-900" : "bg-white/10"}`}>
      <div className={`text-[11px] ${highlight ? "text-maroon-800" : "text-white/70"}`}>{label}</div>
      <div className="font-display text-lg font-extrabold sm:text-xl">
        <CountUp value={value} />
      </div>
    </div>
  );
}

export function PaymentTimeline({ payments }: { payments: PaymentDetail[] }) {
  const { t } = useApp();
  if (!payments.length)
    return <div className="card p-8 text-center text-amber-900/60">🪔 {t("noPayments")}</div>;
  return (
    <motion.ol variants={stagger} initial="hidden" animate="show" className="relative space-y-3 border-l-2 border-dashed border-saffron-300 pl-6">
      {payments.map((p) => (
        <motion.li key={p.id} variants={fadeUp} className="relative">
          <span className="absolute -left-[33px] top-4 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-gold-400 to-saffron-600 ring-4 ring-cream" />
          <div className="card flex items-center justify-between gap-3 p-4">
            <div>
              <div className="flex items-center gap-2 font-semibold text-maroon-800">
                <ReceiptText size={16} className="text-saffron-600" /> #{p.receipt_no}
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{p.mode}</span>
              </div>
              <div className="mt-0.5 text-sm text-amber-900/60">{fmtDate(p.paid_on)}{p.collector_name ? ` · ${p.collector_name}` : ""}</div>
            </div>
            <div className="font-display text-xl font-extrabold text-emerald-700">{rupees(p.amount)}</div>
          </div>
        </motion.li>
      ))}
    </motion.ol>
  );
}

export function ContactButtons({ m, payments }: { m: MemberSummary; payments: PaymentDetail[] }) {
  const { t } = useApp();
  if (!m.phone) return null;
  async function wa() {
    const bank = await bankDetails();
    window.open(whatsappUrl(m.phone, taxMessage(m, payments, bank)), "_blank");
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
