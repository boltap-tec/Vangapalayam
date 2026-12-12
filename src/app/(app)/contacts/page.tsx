"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BookUser, CheckCircle2, MapPin, MessageCircle, Pencil, Phone, Pin, PinOff, Plus, Search, Trash2, UserPlus } from "lucide-react";
import { useApp } from "@/components/Providers";
import { Empty, ListSkeleton, Modal, PageHeader } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { makeMatcher } from "@/lib/search";
import { normalizePhone } from "@/lib/auth-utils";
import { openExternal, saveBlob, whatsappUrl } from "@/lib/data";
import { fmtDate } from "@/lib/format";

type Contact = {
  id: number;
  name: string;
  category: string;
  work: string | null;
  phone: string;
  area: string | null;
  pinned: boolean;
  reports: number;
  added_by: string | null;
  added_by_name: string | null;
  created_at: string;
};

/** Contact categories: [key, icon, Tamil, English, tile colour] */
const CONTACT_CATS: [string, string, string, string, string][] = [
  ["funeral", "⚱️", "இறப்பு / இறுதிச் சடங்கு", "Death / funeral", "bg-slate-100"],
  ["priest", "🙏", "பூசாரி / அர்ச்சகர்", "Priest / poojari", "bg-amber-100"],
  ["music", "🥁", "மேளம் / நாதஸ்வரம்", "Drum / nadhaswaram", "bg-orange-100"],
  ["cooking", "🍲", "சமையல்", "Cooking / catering", "bg-yellow-100"],
  ["pandal", "🎪", "பந்தல் / நாற்காலி / ஒலி", "Pandal / chairs / sound", "bg-rose-100"],
  ["flowers", "🌼", "பூ / மாலை", "Flowers / garlands", "bg-lime-100"],
  ["electric", "💡", "மின்சாரம்", "Electrician", "bg-sky-100"],
  ["plumber", "🚰", "குழாய் பணி", "Plumber", "bg-cyan-100"],
  ["vehicle", "🛺", "வாகனம்", "Vehicle / van", "bg-violet-100"],
  ["medical", "🏥", "மருத்துவர் / ஆம்புலன்ஸ்", "Doctor / ambulance", "bg-red-100"],
  ["other", "📇", "மற்றவை", "Other", "bg-emerald-100"],
];
const CAT = Object.fromEntries(CONTACT_CATS.map((c) => [c[0], c]));
const cat = (k: string) => CAT[k] || CAT.other;

/** Reports needed before a number shows the ⚠️ warning to everyone. */
const WARN_AT = 2;

const isMobile = (p: string) => /^[6-9]\d{9}$/.test(p);
const telHref = (p: string) => (isMobile(p) ? `tel:+91${p}` : `tel:${p}`);
const cleanPhone = (raw: string) => normalizePhone(raw) ?? raw.replace(/\D/g, "");

type Form = { id?: number; name: string; category: string; work: string; phone: string; area: string };
const EMPTY: Form = { name: "", category: "", work: "", phone: "", area: "" };

export default function ContactsPage() {
  const { lang, profile, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const boss = profile?.role === "super" || profile?.role === "admin";
  const me = profile?.user_id;

  const [rows, setRows] = useState<Contact[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [mine, setMine] = useState<Set<number>>(new Set()); // contacts I reported
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const [{ data, error }, { data: rep }] = await Promise.all([
      supabase().from("contacts").select("*"),
      supabase().from("contact_reports").select("contact_id"),
    ]);
    if (error) {
      setMissing(true);
      setRows([]);
      return;
    }
    setRows((data || []) as Contact[]);
    setMine(new Set((rep || []).map((r) => r.contact_id as number)));
  }
  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    (rows || []).forEach((r) => (c[r.category] = (c[r.category] || 0) + 1));
    return c;
  }, [rows]);

  const list = useMemo(() => {
    if (!rows) return [];
    const match = makeMatcher(q);
    return rows
      .filter((r) => (filter === "all" ? true : filter === "reported" ? r.reports > 0 : r.category === filter))
      .filter((r) => match(r.name, r.work, r.phone, r.area, cat(r.category)[2], cat(r.category)[3]))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name));
  }, [rows, q, filter]);

  const canEdit = (c: Contact) => boss || (!!me && c.added_by === me);
  const phoneNow = form ? cleanPhone(form.phone) : "";
  const duplicate = form && phoneNow.length >= 3 ? rows?.find((r) => r.phone === phoneNow && r.id !== form.id) : undefined;

  async function save() {
    if (!form) return;
    const name = form.name.trim();
    const phone = cleanPhone(form.phone);
    if (!name) return toast(L("பெயரை உள்ளிடவும்", "Enter the name"), "error");
    if (!form.category) return toast(L("வகையைத் தேர்ந்தெடுக்கவும்", "Choose a category"), "error");
    if (!/^\d{3,15}$/.test(phone)) return toast(L("சரியான தொலைபேசி எண்ணை உள்ளிடவும்", "Enter a valid phone number"), "error");
    if (duplicate) return toast(L("இந்த எண் ஏற்கனவே சேமிக்கப்பட்டுள்ளது", "This number is already saved"), "error");
    setBusy(true);
    const row = { name, category: form.category, work: form.work.trim() || null, phone, area: form.area.trim() || null };
    const { error } = form.id ? await supabase().from("contacts").update(row).eq("id", form.id) : await supabase().from("contacts").insert(row);
    setBusy(false);
    if (error) return toast(error.message.includes("duplicate") ? L("இந்த எண் ஏற்கனவே சேமிக்கப்பட்டுள்ளது", "This number is already saved") : error.message, "error");
    toast(form.id ? L("மாற்றம் சேமிக்கப்பட்டது", "Changes saved") : L("தொடர்பு சேர்க்கப்பட்டது 🙏", "Contact added 🙏"));
    setForm(null);
    load();
  }

  async function remove(c: Contact) {
    if (!confirm(L(`"${c.name}" தொடர்பை நீக்கவா?`, `Delete "${c.name}"?`))) return;
    const { error } = await supabase().from("contacts").delete().eq("id", c.id);
    if (error) return toast(error.message, "error");
    toast(L("நீக்கப்பட்டது", "Deleted"));
    load();
  }

  async function togglePin(c: Contact) {
    const { error } = await supabase().from("contacts").update({ pinned: !c.pinned }).eq("id", c.id);
    if (error) return toast(error.message, "error");
    load();
  }

  async function report(c: Contact) {
    if (!confirm(L(`${c.name} — ${c.phone} தவறான எண் என்று தெரிவிக்கவா?`, `Report ${c.phone} (${c.name}) as a wrong number?`))) return;
    const { error } = await supabase().rpc("report_contact", { cid: c.id });
    if (error) return toast(error.message, "error");
    toast(L("நன்றி — நிர்வாகிக்கு தெரிவிக்கப்பட்டது", "Thanks — the admin will check it"));
    load();
  }

  async function markOk(c: Contact) {
    const { error } = await supabase().from("contacts").update({ reports: 0 }).eq("id", c.id);
    if (error) return toast(error.message, "error");
    toast(L("எண் சரி என குறிக்கப்பட்டது", "Marked as correct"));
    load();
  }

  async function saveToPhone(c: Contact) {
    const tel = isMobile(c.phone) ? `+91${c.phone}` : c.phone;
    const esc = (s: string) => s.replace(/[\\;,]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
    const note = [cat(c.category)[2], c.work, c.area].filter(Boolean).join(" · ");
    const vcf = ["BEGIN:VCARD", "VERSION:3.0", `FN:${esc(c.name)}`, `N:${esc(c.name)};;;;`, `TEL;TYPE=CELL:${tel}`, note && `NOTE:${esc(note)}`, "END:VCARD"].filter(Boolean).join("\r\n");
    await saveBlob(`${c.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "contact"}.vcf`, new Blob([vcf], { type: "text/vcard" }));
  }

  const reportedCount = (rows || []).filter((r) => r.reports > 0).length;

  return (
    <>
      <PageHeader
        title={`📇 ${L("முக்கிய தொடர்புகள்", "Useful Numbers")}`}
        subtitle={L("ஊருக்கு பயனுள்ள தொடர்புகள் — அனைவரும் சேர்க்கலாம்", "Useful numbers for the village — anyone can add")}
        actions={
          !missing && (
            <button className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}>
              <UserPlus size={18} /> {L("தொடர்பு சேர்", "Add contact")}
            </button>
          )
        }
      />

      {!rows ? (
        <ListSkeleton />
      ) : missing ? (
        <div className="card p-5 text-sm text-amber-900/80">
          📇 {L("தொடர்புகள் பகுதி இன்னும் இயக்கப்படவில்லை.", "Contacts are not switched on yet.")}{" "}
          {boss && L("Supabase SQL Editor-இல் supabase/contacts.sql ஐ ஒருமுறை இயக்கவும்.", "Run supabase/contacts.sql once in the Supabase SQL Editor.")}
        </div>
      ) : (
        <>
          <div className="card mb-4 space-y-3 p-4">
            <div className="relative">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-900/40" />
              <input className="input !pl-10 !py-2" placeholder={L("பெயர், வேலை, ஊர் அல்லது எண் தேடு…", "Search name, work, area or number…")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <CatChip active={filter === "all"} onClick={() => setFilter("all")}>
                {L("அனைத்தும்", "All")} · {rows.length}
              </CatChip>
              {CONTACT_CATS.filter((c) => counts[c[0]]).map((c) => (
                <CatChip key={c[0]} active={filter === c[0]} onClick={() => setFilter(c[0])}>
                  {c[1]} {L(c[2], c[3])} · {counts[c[0]]}
                </CatChip>
              ))}
              {boss && reportedCount > 0 && (
                <CatChip active={filter === "reported"} onClick={() => setFilter("reported")} warn>
                  ⚠️ {L("தவறு என புகார்", "Reported")} · {reportedCount}
                </CatChip>
              )}
            </div>
          </div>

          {list.length === 0 ? (
            rows.length === 0 ? (
              <div className="card flex flex-col items-center gap-3 p-8 text-center">
                <BookUser size={40} className="text-saffron-500" />
                <p className="text-amber-900/70">{L("இன்னும் தொடர்புகள் இல்லை. முதல் தொடர்பைச் சேர்க்கவும்!", "No contacts yet. Add the first one!")}</p>
                <button className="btn btn-primary" onClick={() => setForm({ ...EMPTY })}>
                  <Plus size={18} /> {L("தொடர்பு சேர்", "Add contact")}
                </button>
              </div>
            ) : (
              <Empty text={L("எதுவும் கிடைக்கவில்லை", "Nothing found")} />
            )
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <AnimatePresence initial={false}>
                {list.map((c, i) => {
                  const k = cat(c.category);
                  const warn = c.reports >= WARN_AT;
                  return (
                    <motion.div
                      key={c.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ delay: Math.min(i, 12) * 0.02 }}
                      className={`card relative p-4 ${c.pinned ? "ring-2 ring-gold-400" : ""} ${warn ? "border-l-4 border-red-400" : ""}`}
                    >
                      {c.pinned && (
                        <span className="absolute -top-2 right-4 rounded-full bg-gold-400 px-2 py-0.5 text-[10px] font-bold text-maroon-900 shadow">📌 {L("முக்கியம்", "Pinned")}</span>
                      )}
                      <div className="flex items-start gap-3">
                        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${k[4]}`}>{k[1]}</span>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold leading-tight text-maroon-900">{c.name}</div>
                          <div className="text-xs font-semibold text-saffron-600">{L(k[2], k[3])}</div>
                          {c.work && <p className="mt-1 whitespace-pre-line text-sm text-amber-950/80">{c.work}</p>}
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-amber-900/60">
                            <a href={telHref(c.phone)} className="money font-semibold text-maroon-800">📞 {c.phone}</a>
                            {c.area && (
                              <span className="flex items-center gap-0.5">
                                <MapPin size={12} /> {c.area}
                              </span>
                            )}
                          </div>
                          {warn && (
                            <div className="mt-1.5 flex items-center gap-1 text-xs font-bold text-red-600">
                              <AlertTriangle size={13} /> {L(`${c.reports} பேர் இந்த எண் தவறு என்கிறார்கள்`, `${c.reports} people say this number is wrong`)}
                            </div>
                          )}
                          {!warn && boss && c.reports > 0 && (
                            <div className="mt-1.5 text-xs font-semibold text-amber-700">⚠️ {L(`${c.reports} புகார்`, `${c.reports} report`)}</div>
                          )}
                          <div className="mt-1 text-[11px] text-amber-900/45">
                            {L("சேர்த்தவர்", "Added by")} {c.added_by_name || "—"} · {fmtDate(c.created_at)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <a href={telHref(c.phone)} className="btn btn-primary !px-3 !py-1.5 text-sm">
                          <Phone size={15} /> {L("அழை", "Call")}
                        </a>
                        {isMobile(c.phone) && (
                          <button onClick={() => openExternal(whatsappUrl(c.phone, ""))} className="btn !bg-emerald-600 !px-3 !py-1.5 text-sm !text-white">
                            <MessageCircle size={15} /> WhatsApp
                          </button>
                        )}
                        <button onClick={() => saveToPhone(c)} className="btn btn-ghost !px-3 !py-1.5 text-sm" title={L("கைபேசியில் சேமி", "Save to phone")}>
                          <BookUser size={15} /> {L("சேமி", "Save")}
                        </button>
                        <span className="flex-1" />
                        {boss && (
                          <IconBtn onClick={() => togglePin(c)} title={c.pinned ? L("பின் நீக்கு", "Unpin") : L("மேலே பின் செய்", "Pin to top")}>
                            {c.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                          </IconBtn>
                        )}
                        {boss && c.reports > 0 && (
                          <IconBtn onClick={() => markOk(c)} title={L("எண் சரி", "Number is correct")}>
                            <CheckCircle2 size={16} className="text-emerald-600" />
                          </IconBtn>
                        )}
                        {canEdit(c) && (
                          <IconBtn onClick={() => setForm({ id: c.id, name: c.name, category: c.category, work: c.work || "", phone: c.phone, area: c.area || "" })} title={L("திருத்து", "Edit")}>
                            <Pencil size={16} />
                          </IconBtn>
                        )}
                        {canEdit(c) && (
                          <IconBtn onClick={() => remove(c)} title={L("நீக்கு", "Delete")}>
                            <Trash2 size={16} className="text-red-600" />
                          </IconBtn>
                        )}
                        {!canEdit(c) &&
                          (mine.has(c.id) ? (
                            <span className="text-[11px] font-semibold text-amber-900/50">✔ {L("புகார் அளித்தீர்கள்", "You reported")}</span>
                          ) : (
                            <IconBtn onClick={() => report(c)} title={L("தவறான எண் என தெரிவி", "Report wrong number")}>
                              <AlertTriangle size={16} className="text-amber-600" />
                            </IconBtn>
                          ))}
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? L("தொடர்பைத் திருத்து", "Edit contact") : L("புதிய தொடர்பு", "New contact")}>
        {form && (
          <div className="space-y-3">
            <label className="block">
              <span className="label">{L("பெயர்", "Name")} *</span>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={L("எ.கா. ஆறுமுகம்", "e.g. Arumugam")} />
            </label>
            <div>
              <span className="label">{L("வகை", "Category")} *</span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {CONTACT_CATS.map((c) => (
                  <button
                    key={c[0]}
                    type="button"
                    onClick={() => setForm({ ...form, category: c[0] })}
                    className={`flex items-center gap-1.5 rounded-xl px-2 py-2 text-left text-xs font-semibold ring-1 transition ${form.category === c[0] ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}
                  >
                    <span className="text-base">{c[1]}</span> <span className="min-w-0">{L(c[2], c[3])}</span>
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="label">{L("தொலைபேசி எண்", "Phone number")} *</span>
              <input className="input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="98xxxxxxxx" />
            </label>
            {duplicate && (
              <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
                ⚠️ {L("இந்த எண் ஏற்கனவே உள்ளது:", "This number is already saved:")}{" "}
                <b>
                  {cat(duplicate.category)[1]} {duplicate.name}
                </b>
                {duplicate.work ? ` — ${duplicate.work}` : ""}
              </div>
            )}
            <label className="block">
              <span className="label">{L("வேலை விவரம்", "Work description")}</span>
              <textarea className="input min-h-[80px]" value={form.work} onChange={(e) => setForm({ ...form, work: e.target.value })} placeholder={L("எ.கா. இறுதிச் சடங்கு முழு ஏற்பாடு, 24 மணி நேரமும் கிடைப்பார்", "e.g. Full funeral arrangements, available 24 hours")} />
            </label>
            <label className="block">
              <span className="label">{L("ஊர் / பகுதி", "Area / village")}</span>
              <input className="input" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
            </label>
            <div className="flex gap-2 pt-1">
              <button className="btn btn-ghost flex-1" onClick={() => setForm(null)}>
                {L("ரத்து", "Cancel")}
              </button>
              <button className="btn btn-primary flex-1" disabled={busy || !!duplicate} onClick={save}>
                {busy ? "…" : L("சேமி", "Save")}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function CatChip({ active, onClick, warn, children }: { active: boolean; onClick: () => void; warn?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition sm:px-3.5 sm:py-1.5 sm:text-sm ${
        active ? (warn ? "bg-red-600 text-white" : "bg-maroon-600 text-white shadow-md shadow-maroon-600/30") : warn ? "bg-red-50 text-red-700 ring-1 ring-red-200" : "bg-white text-maroon-800 ring-1 ring-amber-200"
      }`}
    >
      {children}
    </button>
  );
}

function IconBtn({ onClick, title, children }: { onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={title} aria-label={title} className="rounded-full bg-white p-2 text-maroon-700 shadow-sm ring-1 ring-amber-200 transition hover:bg-amber-50 active:scale-90">
      {children}
    </button>
  );
}
