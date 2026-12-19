"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Banknote, Camera, CreditCard, HeartHandshake, Images, MessageCircle, Pencil, Plus, QrCode, Search, Send, Trash2, X } from "lucide-react";
import { AnimIcon, NAV_STYLE, hoverParent, type AnimName } from "@/components/AnimIcon";
import { MODE, ModePill, modeOf } from "@/components/PayMode";
import { useApp } from "@/components/Providers";
import { WithCall } from "@/components/CallButton";
import { Empty, ListSkeleton, Modal, PageHeader, Segmented, fadeUp, stagger } from "@/components/ui";
import { DonorPhotoModal, PhotoButtons, useFileUrl } from "@/components/DonorPhoto";
import { DonorPosterModal } from "@/components/DonorPosterModal";
import { photoUrl, supabase } from "@/lib/supabase";
import { donorPhotoPath, loadDonorPhotos, saveDonorPhoto, type DonorPhotos } from "@/lib/donorPhotos";
import { donationMessage, loadMsgTemplates, whatsappUrl, openExternal } from "@/lib/data";
import { normalizePhone } from "@/lib/auth-utils";
import { fmtDate, rupees, todayISO } from "@/lib/format";
import { makeMatcher } from "@/lib/search";
import type { Donation } from "@/lib/types";

export default function DonationsPage() {
  const { t, lang, profile, toast } = useApp();
  const [rows, setRows] = useState<Donation[] | null>(null);
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState<DonorPhotos>({});
  const [photoFor, setPhotoFor] = useState<Donation | null>(null);
  const [posterIds, setPosterIds] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<Donation | null>(null);
  const [q, setQ] = useState("");
  const canAdd = profile?.role === "super" || profile?.role === "admin";
  const canEdit = profile?.role === "super"; // the database allows only super to change a donation

  const load = () =>
    supabase().from("donations").select("*").order("paid_on", { ascending: false }).order("receipt_no", { ascending: false }).then(({ data }) => setRows((data || []) as Donation[]));
  // Photos are an extra: the list still works if they can't be loaded
  const loadPhotos = () => loadDonorPhotos().then(setPhotos).catch(() => {});
  const [, setTpl] = useState(0);
  useEffect(() => {
    load();
    loadPhotos();
    loadMsgTemplates().then(() => setTpl(1)); // WhatsApp links use the wording from /settings
  }, []);

  async function remove(d: Donation) {
    if (!confirm(`#${d.receipt_no} ${d.name} – ${t("delete")}?`)) return;
    const { error } = await supabase().from("donations").delete().eq("id", d.id);
    if (error) return toast(error.message, "error");
    load();
  }

  const shown = useMemo(() => {
    // Names match by sound too, so "lakshmi" finds லட்சுமி
    const whole = makeMatcher(q);
    const words = q.trim().split(/\s+/).filter(Boolean).map((w) => ({ w, match: makeMatcher(w) }));
    return (rows || []).filter((d) => {
      const texts = [d.name, String(d.receipt_no), d.phone, String(Number(d.amount)), d.remarks];
      if (whole(...texts)) return true;
      // "#12" = that receipt number only
      return words.every(({ w, match }) => (/^#\d+$/.test(w) ? String(d.receipt_no) === w.slice(1) : match(...texts)));
    });
  }, [rows, q]);

  const total = shown.reduce((a, d) => a + Number(d.amount), 0);
  const byMode = (m: string) => shown.filter((d) => d.mode === m).reduce((a, d) => a + Number(d.amount), 0);
  const heart = NAV_STYLE["/donations"];

  return (
    <>
      <PageHeader
        title={t("donations")}
        subtitle={rows ? `${q.trim() ? `${shown.length}/` : ""}${rows.length} · ${rupees(total)}` : t("loading")}
        actions={
          canAdd && (
            <div className="flex flex-wrap gap-2">
              {!!shown.length && (
                <motion.button {...hoverParent} onClick={() => setPosterIds(shown.map((d) => d.id))} className="btn btn-ghost !py-2 text-sm">
                  <AnimIcon anim="beat"><Images size={16} /></AnimIcon> {lang === "ta" ? "போஸ்டர்" : "Poster"}
                </motion.button>
              )}
              <motion.button {...hoverParent} onClick={() => setOpen(true)} className="btn btn-primary !py-2 text-sm">
                <AnimIcon anim="spin"><Plus size={16} /></AnimIcon> {t("addDonation")}
              </motion.button>
            </div>
          )
        }
      />
      {!rows ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <Empty text={t("noResults")} />
      ) : (
        <>
        <div className="relative mb-4">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
          <input
            className="input !px-11 !py-2.5"
            placeholder={lang === "ta" ? "பெயர், ரசீது எண், தொலைபேசி அல்லது தொகை தேடு…" : "Search name, receipt no, phone or amount…"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button type="button" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-amber-900/50 hover:bg-amber-50" aria-label={lang === "ta" ? "தேடலை அழி" : "Clear search"}><X size={16} /></button>
          )}
        </div>
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Sum icon={<HeartHandshake size={18} />} anim="beat" style={{ background: `linear-gradient(135deg, ${heart.c}, ${heart.d})` }} label="Total" value={total} strong />
          <Sum icon={<Banknote size={18} />} anim={MODE.Cash.a} tone={MODE.Cash.tone} label="Cash" value={byMode("Cash")} />
          <Sum icon={<CreditCard size={18} />} anim={MODE.Account.a} tone={MODE.Account.tone} label="Account" value={byMode("Account")} />
          <Sum icon={<QrCode size={18} />} anim={MODE.UPI.a} tone={MODE.UPI.tone} label="UPI" value={byMode("UPI")} />
        </div>
        {shown.length === 0 && <Empty text={t("noResults")} />}
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-3 lg:grid-cols-2">
          {shown.map((d) => (
            <motion.div key={d.id} variants={fadeUp} initial="hidden" animate="show" className="card relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
              <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: `linear-gradient(180deg, ${modeOf(d.mode).c}, ${modeOf(d.mode).c}55)` }} />
              <motion.div {...hoverParent} className="flex items-center gap-2.5 p-3 pl-4 sm:gap-3 sm:p-4 sm:pl-5" style={{ perspective: 200 }}>
              <WithCall phone={d.phone} name={d.name} size={48}>
                <DonorIcon donor={d} version={photos[d.id]} onClick={canAdd ? () => setPhotoFor(d) : undefined} label={lang === "ta" ? "படம்" : "Photo"} />
              </WithCall>
              <div className="min-w-0 flex-1 pl-1">
                <div className="truncate font-bold text-maroon-900">{d.name}</div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-amber-900/55">#{d.receipt_no} · {fmtDate(d.paid_on)} <ModePill mode={d.mode} /></div>
              </div>
              <div className="money shrink-0 font-display text-base font-extrabold text-emerald-700 sm:text-lg">{rupees(d.amount)}</div>
              </motion.div>
              {(canAdd || d.phone) && (
                <div className="flex flex-wrap items-center gap-1 px-3 pb-3 pl-4 sm:px-4 sm:pl-5">
                  {canAdd && (
                    <motion.button {...hoverParent} onClick={() => setPosterIds([d.id])} className="btn btn-ghost shrink-0 whitespace-nowrap !px-3 !py-1.5 text-xs">
                      <AnimIcon anim="beat"><Send size={15} /></AnimIcon> {lang === "ta" ? "நன்றி படம் அனுப்பு" : "Send thank-you image"}
                    </motion.button>
                  )}
                  <span className="flex-1" />
                  {d.phone && (
                    <a href={whatsappUrl(d.phone, donationMessage(d))} target="_blank" className="shrink-0 rounded-full p-2 text-emerald-600 hover:bg-emerald-50" aria-label="whatsapp">
                      <AnimIcon href="/questions"><MessageCircle size={18} /></AnimIcon>
                    </a>
                  )}
                  {canEdit && (
                    <button onClick={() => setEditing(d)} className="shrink-0 rounded-full p-2 text-saffron-700 hover:bg-amber-50" aria-label={`${t("edit")}: ${d.name}`}>
                      <AnimIcon anim="shake"><Pencil size={17} /></AnimIcon>
                    </button>
                  )}
                  {profile?.role === "super" && (
                    <button onClick={() => remove(d)} className="shrink-0 rounded-full p-2 text-red-600 hover:bg-red-50" aria-label="delete">
                      <AnimIcon anim="shake"><Trash2 size={16} /></AnimIcon>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </motion.div>
        </>
      )}
      <DonationForm
        key={editing?.id ?? "add"}
        donation={editing}
        photo={editing && photos[editing.id] ? photoUrl(donorPhotoPath(editing.id), photos[editing.id]) : null}
        open={open || !!editing}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        onSaved={async (edited) => {
          await Promise.all([load(), loadPhotos()]);
          // After an edit, go on to the photo: take one, or send the thank-you image
          if (edited) setPhotoFor(edited);
        }}
      />
      <DonorPhotoModal
        donor={photoFor}
        version={photoFor ? photos[photoFor.id] : undefined}
        onClose={() => setPhotoFor(null)}
        onChanged={loadPhotos}
        onPoster={(d) => {
          setPhotoFor(null);
          setPosterIds([d.id]);
        }}
      />
      {posterIds && rows && <DonorPosterModal rows={rows} photos={photos} initial={posterIds} onClose={() => setPosterIds(null)} />}
    </>
  );
}

/** Donor's photo (or the heart). Collectors tap it to add a photo; the small camera shows that. */
function DonorIcon({ donor, version, onClick, label }: { donor: Donation; version?: string; onClick?: () => void; label: string }) {
  const heart = NAV_STYLE["/donations"];
  const face = (
    <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl text-white shadow" style={{ background: `linear-gradient(135deg, ${heart.c}, ${heart.d})` }}>
      {version ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl(donorPhotoPath(donor.id), version)!} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <AnimIcon href="/donations"><HeartHandshake size={22} /></AnimIcon>
      )}
    </span>
  );
  if (!onClick) return face;
  return (
    <button type="button" onClick={onClick} aria-label={`${label}: ${donor.name}`} className="relative block">
      {face}
      <span className="absolute -left-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-maroon-800 shadow"><Camera size={12} /></span>
    </button>
  );
}

const BLANK = { receipt_no: "", name: "", phone: "", amount: "", mode: "Cash" as Donation["mode"], remarks: "" };

/** Add a donation, or edit one when `donation` is given. Mount it with a new key for each donation. */
function DonationForm({ donation, photo: current, open, onClose, onSaved }: { donation: Donation | null; photo: string | null; open: boolean; onClose: () => void; onSaved: (edited: Donation | null) => void }) {
  const { t, lang, toast, profile } = useApp();
  const [f, setF] = useState(() =>
    donation
      ? { receipt_no: String(donation.receipt_no), name: donation.name, phone: donation.phone || "", paid_on: donation.paid_on, amount: String(Number(donation.amount)), mode: donation.mode, remarks: donation.remarks || "" }
      : { ...BLANK, paid_on: todayISO() }
  );
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const picked = useFileUrl(photo);
  const preview = picked || current;

  useEffect(() => {
    if (open && !donation) supabase().rpc("next_donation_no").then(({ data }) => typeof data === "number" && setF((x) => ({ ...x, receipt_no: String(data) })));
  }, [open, donation]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const phone = f.phone ? normalizePhone(f.phone) : null;
    if (f.phone && !phone) return toast("Mobile number?", "error");
    if (!(Number(f.amount) > 0)) return toast(`${t("amount")}?`, "error");
    setBusy(true);
    const fields = { receipt_no: Number(f.receipt_no), name: f.name.trim(), phone, paid_on: f.paid_on, amount: Number(f.amount), mode: f.mode, remarks: f.remarks || null };
    const { data: saved, error } = await (donation
      ? supabase().from("donations").update(fields).eq("id", donation.id).select("*").single()
      : supabase().from("donations").insert({ ...fields, collected_by: profile?.user_id }).select("*").single());
    if (error) {
      setBusy(false);
      return toast(error.message.includes("duplicate") ? t("receiptExists") : error.message, "error");
    }
    // The donation is already saved; a failed photo can be added again from the list
    let photoOk = true;
    if (photo) await saveDonorPhoto(saved.id, photo).catch(() => (photoOk = false));
    setBusy(false);
    if (photoOk) toast(t("saved"));
    else toast(lang === "ta" ? "நன்கொடை சேமிக்கப்பட்டது; படம் சேமிக்கப்படவில்லை" : "Donation saved, but the photo was not", "error");
    setPhoto(null);
    if (!donation) {
      if (phone) openExternal(whatsappUrl(phone, donationMessage(fields, await loadMsgTemplates())));
      setF({ ...BLANK, paid_on: todayISO() });
    }
    onSaved(donation ? (saved as Donation) : null);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={donation ? `${t("edit")} · #${donation.receipt_no}` : t("addDonation")}>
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
          <input className="input font-display text-xl font-bold" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") })} required />
        </div>
        <Segmented value={f.mode} onChange={(v) => setF({ ...f, mode: v })} options={[{ value: "Cash", label: "Cash" }, { value: "Account", label: "Account" }, { value: "UPI", label: "UPI" }]} />
        <div>
          <label className="label">{t("remarks")}</label>
          <input className="input" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} />
        </div>
        <div>
          <label className="label">{lang === "ta" ? "படம் (விருப்பம்)" : "Photo (optional)"}</label>
          <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover object-[50%_30%] shadow" />
            )}
            <div className={`min-w-0 flex-1 ${preview ? "order-last basis-full sm:order-none sm:basis-0" : ""}`}><PhotoButtons disabled={busy} onPick={setPhoto} /></div>
            {picked && (
              <button type="button" onClick={() => setPhoto(null)} className="shrink-0 rounded-full p-2 text-red-600 hover:bg-red-50" aria-label={lang === "ta" ? "படத்தை நீக்கு" : "Remove photo"}><Trash2 size={16} /></button>
            )}
          </div>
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
