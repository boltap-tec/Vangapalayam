"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Check, Eye, HeartHandshake, Landmark, MessageCircle, MessageSquareText, RotateCcw, Save, Search } from "lucide-react";
import { useApp } from "@/components/Providers";
import { FINANCE_KEY, loadFinanceViewers, setFinanceViewersCache } from "@/components/FinanceGate";
import { ListSkeleton, PageHeader, fadeUp, stagger } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import {
  DEFAULT_MSG,
  MSG_KEY,
  donationMessage,
  loadMsgTemplates,
  receiptSms,
  setMsgCache,
  taxMessage,
  type MsgTemplates,
  fetchAll,
} from "@/lib/data";
import type { MemberSummary, PaymentDetail, Role } from "@/lib/types";

type Person = { user_id: string; display_name: string | null; phone: string; role: Role };

/** Made-up member and receipt, only for the previews. */
const SAMPLE_M = {
  ref_number: "AN001",
  name: "முருகேசன்",
  new_tax: 5000,
  new_paid: 3000,
  new_pending: 2000,
  old_tax: 1000,
  old_paid: 500,
  old_pending: 500,
} as unknown as MemberSummary;
const SAMPLE_P = { receipt_no: 1234, paid_on: "2026-12-17", amount: 1000, mode: "Cash" } as unknown as PaymentDetail;

type Field = keyof MsgTemplates;
const VARS: Record<Field, string[]> = {
  donation: ["name", "receipt_no", "date", "amount", "mode"],
  taxHeader: ["name", "ref"],
  taxNote: ["name", "ref"],
  taxBank: ["name", "ref"],
  receiptSms: ["name", "ref", "book", "receipt_no", "date", "amount", "mode", "pending", "old_pending"],
};
const VAR_LABEL: Record<string, [string, string]> = {
  name: ["பெயர்", "Name"],
  ref: ["Ref எண்", "Ref no."],
  receipt_no: ["ரசீது எண்", "Receipt no."],
  date: ["தேதி", "Date"],
  amount: ["தொகை", "Amount"],
  mode: ["முறை", "Mode"],
  book: ["பழைய வரி என்றால் 'பழைய வரி '", "'பழைய வரி ' for old tax"],
  pending: ["நிலுவை", "Pending"],
  old_pending: ["பழைய நிலுவை (இருந்தால்)", "Old pending (if any)"],
};

export default function SettingsPage() {
  const { profile, lang, toast } = useApp();
  const router = useRouter();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [tpl, setTpl] = useState<MsgTemplates | null>(null);
  const [bank, setBank] = useState("");
  const [saved, setSaved] = useState<{ tpl: MsgTemplates; bank: string; viewers: string[] } | null>(null);
  const [viewers, setViewers] = useState<string[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile && profile.role !== "super") router.replace("/");
  }, [profile, router]);

  useEffect(() => {
    Promise.all([loadMsgTemplates(true), supabase().from("settings").select("value").eq("key", "bank_details").maybeSingle(), loadFinanceViewers(true)]).then(
      ([m, { data }, v]) => {
        const b = data?.value ?? "";
        setTpl(m);
        setBank(b);
        setViewers(v);
        setSaved({ tpl: m, bank: b, viewers: v });
      }
    );
    fetchAll<Person>((a, b) => supabase().from("profiles").select("user_id,display_name,phone,role").order("phone").range(a, b)).then(setPeople);
  }, []);

  if (!tpl) return <ListSkeleton />;
  const set = (k: Field) => (v: string) => setTpl({ ...tpl, [k]: v });
  const sameViewers = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const dirty = !!saved && (bank !== saved.bank || !sameViewers(viewers, saved.viewers) || (Object.keys(tpl) as Field[]).some((k) => tpl[k] !== saved.tpl[k]));

  async function save() {
    if (!tpl) return;
    setBusy(true);
    // Only store what differs from the built-in wording, so later default fixes still reach unchanged fields.
    const changed = Object.fromEntries((Object.keys(tpl) as Field[]).filter((k) => tpl[k].trim() && tpl[k] !== DEFAULT_MSG[k]).map((k) => [k, tpl[k]]));
    const clean: MsgTemplates = { ...DEFAULT_MSG, ...changed };
    const { error } = await supabase()
      .from("settings")
      .upsert([
        { key: MSG_KEY, value: JSON.stringify(changed) },
        { key: "bank_details", value: bank.trim() },
        { key: FINANCE_KEY, value: JSON.stringify(viewers) },
      ]);
    setBusy(false);
    if (error) return toast(error.message, "error");
    setMsgCache(clean, bank.trim());
    setTpl(clean);
    setBank(bank.trim());
    setFinanceViewersCache(viewers);
    setSaved({ tpl: clean, bank: bank.trim(), viewers });
    toast(L("சேமிக்கப்பட்டது", "Saved"));
  }

  const donationPreview = donationMessage({ name: "முருகேசன்", receipt_no: 56, paid_on: "2026-12-17", amount: 1001, mode: "Cash" }, tpl);
  const taxPreview = taxMessage(SAMPLE_M, [SAMPLE_P], bank.trim(), SAMPLE_P, [], "new", tpl);
  const smsPreview = receiptSms(SAMPLE_M, SAMPLE_P, "new", tpl);

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <PageHeader
        title={L("அமைப்புகள் — செய்தி வாசகம்", "Settings — message wording")}
        subtitle={L(
          "நன்கொடையாளருக்கும் வரி செலுத்தியவருக்கும் அனுப்பும் செய்திகளின் வாசகத்தை இங்கே மாற்றலாம். { } உள்ளவை தானாக நிரப்பப்படும்.",
          "Change the wording of the messages sent to donors and tax payers. Words in { } are filled in automatically."
        )}
      />
      <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-4">
        <FinanceViewers people={people} viewers={viewers} setViewers={setViewers} L={L} />

        <Section
          icon={<HeartHandshake size={20} />}
          color="#DB2777"
          title={L("நன்கொடை நன்றி செய்தி (WhatsApp)", "Donation thank-you message (WhatsApp)")}
          preview={donationPreview}
          L={L}
        >
          <TplBox field="donation" value={tpl.donation} onChange={set("donation")} rows={9} L={L} lang={lang} />
        </Section>

        <Section
          icon={<MessageCircle size={20} />}
          color="#059669"
          title={L("வரி ரசீது / விபர செய்தி (WhatsApp)", "Tax receipt / details message (WhatsApp)")}
          note={L(
            "வரி தொகை, நிலுவை, ரசீது பட்டியல் ஆகியவை தானாக சேர்க்கப்படும்; கீழே உள்ள வரிகளை மட்டும் மாற்றலாம்.",
            "Tax, pending and the receipt list are added automatically; only the lines below can be changed."
          )}
          preview={taxPreview}
          L={L}
        >
          <label className="label">{L("தொடக்க வரி", "First line")}</label>
          <TplBox field="taxHeader" value={tpl.taxHeader} onChange={set("taxHeader")} rows={2} L={L} lang={lang} />
          <label className="label mt-3">{L("வேண்டுகோள் / நன்றி பத்தி", "Request / thanks paragraph")}</label>
          <TplBox field="taxNote" value={tpl.taxNote} onChange={set("taxNote")} rows={5} L={L} lang={lang} />
          <label className="label mt-3">{L("வங்கி விபரத்திற்கு முன் வரும் வரி", "Line before the bank details")}</label>
          <TplBox field="taxBank" value={tpl.taxBank} onChange={set("taxBank")} rows={2} L={L} lang={lang} />
          <label className="label mt-3 flex items-center gap-1.5">
            <Landmark size={15} /> {L("கோவில் வங்கி விபரம்", "Temple bank details")}
          </label>
          <textarea className="input min-h-28 font-mono text-sm" value={bank} onChange={(e) => setBank(e.target.value)} />
        </Section>

        <Section
          icon={<MessageSquareText size={20} />}
          color="#0284C7"
          title={L("ரசீது SMS", "Receipt SMS")}
          note={L(
            `SMS சுருக்கமாக இருக்கட்டும் — தமிழ் SMS 70 எழுத்துக்கு ஒரு செய்தியாக கணக்கிடப்படும். இப்போது ${smsPreview.length} எழுத்துகள் ≈ ${Math.ceil(smsPreview.length / 67)} SMS.`,
            `Keep it short — Tamil SMS is charged per ~70 characters. Now ${smsPreview.length} characters ≈ ${Math.ceil(smsPreview.length / 67)} SMS.`
          )}
          preview={smsPreview}
          L={L}
        >
          <TplBox field="receiptSms" value={tpl.receiptSms} onChange={set("receiptSms")} rows={4} L={L} lang={lang} />
        </Section>
      </motion.div>

      <div className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 md:bottom-6 md:pl-64">
        <button onClick={save} disabled={busy || !dirty} className="btn btn-primary w-full max-w-sm py-3.5 text-lg shadow-xl">
          <Save size={20} /> {busy ? "…" : dirty ? L("சேமி", "Save") : L("மாற்றம் இல்லை", "No changes")}
        </button>
      </div>
    </div>
  );
}

function Section({
  icon,
  color,
  title,
  note,
  preview,
  children,
  L,
}: {
  icon: React.ReactNode;
  color: string;
  title: string;
  note?: string;
  preview: string;
  children: React.ReactNode;
  L: (ta: string, en: string) => string;
}) {
  return (
    <motion.section variants={fadeUp} className="card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-amber-100 p-4" style={{ background: `${color}12` }}>
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow" style={{ background: color }}>
          {icon}
        </span>
        <h2 className="font-display text-lg font-bold text-maroon-900">{title}</h2>
      </div>
      <div className="space-y-1 p-4">
        {note && <p className="mb-2 text-sm text-amber-900/70">{note}</p>}
        {children}
        <details className="mt-3 rounded-xl bg-emerald-50/70 p-3" open>
          <summary className="cursor-pointer text-sm font-semibold text-emerald-800">{L("முன்னோட்டம் (மாதிரி விபரங்களுடன்)", "Preview (with sample details)")}</summary>
          <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm text-emerald-950">{preview}</pre>
        </details>
      </div>
    </motion.section>
  );
}

function TplBox({
  field,
  value,
  onChange,
  rows,
  L,
  lang,
}: {
  field: Field;
  value: string;
  onChange: (v: string) => void;
  rows: number;
  L: (ta: string, en: string) => string;
  lang: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function insert(v: string) {
    const el = ref.current;
    const token = `{${v}}`;
    if (!el) return onChange(value + token);
    const a = el.selectionStart ?? value.length;
    const b = el.selectionEnd ?? value.length;
    onChange(value.slice(0, a) + token + value.slice(b));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + token.length, a + token.length);
    });
  }
  return (
    <div>
      <textarea ref={ref} className="input text-[15px] leading-relaxed" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {VARS[field].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => insert(v)}
            title={VAR_LABEL[v][lang === "ta" ? 0 : 1]}
            className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            {`{${v}}`} <span className="font-normal text-amber-900/60">{VAR_LABEL[v][lang === "ta" ? 0 : 1]}</span>
          </button>
        ))}
        {value !== DEFAULT_MSG[field] && (
          <button type="button" onClick={() => onChange(DEFAULT_MSG[field])} className="ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-maroon-700 hover:bg-maroon-50">
            <RotateCcw size={13} /> {L("பழைய வாசகம்", "Default wording")}
          </button>
        )}
      </div>
    </div>
  );
}

const ROLE_LABEL: Record<Role, [string, string]> = {
  super: ["தலைமை நிர்வாகி", "Super admin"],
  admin: ["நிர்வாகி", "Admin"],
  collector: ["வசூலிப்பவர்", "Collector"],
  viewer: ["பார்வையாளர்", "Viewer"],
  member: ["உறுப்பினர்", "Member"],
};

/** Pick who may see village-wide money totals; everyone else sees them blurred. */
function FinanceViewers({
  people,
  viewers,
  setViewers,
  L,
}: {
  people: Person[];
  viewers: string[];
  setViewers: (v: string[]) => void;
  L: (ta: string, en: string) => string;
}) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  // Staff and already-chosen people are listed; members appear when searched for.
  const list = people
    .filter((p) => p.role !== "super")
    .filter((p) => (query ? `${p.display_name || ""} ${p.phone}`.toLowerCase().includes(query) : p.role !== "member" || viewers.includes(p.user_id)))
    .sort((a, b) => Number(viewers.includes(b.user_id)) - Number(viewers.includes(a.user_id)))
    .slice(0, 60);
  const toggle = (id: string) => setViewers(viewers.includes(id) ? viewers.filter((x) => x !== id) : [...viewers, id]);

  return (
    <motion.section variants={fadeUp} className="card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-amber-100 p-4" style={{ background: "#7C3AED12" }}>
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow" style={{ background: "#7C3AED" }}>
          <Eye size={20} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-maroon-900">{L("மொத்த தொகையைப் பார்க்க அனுமதி", "Who can see money totals")}</h2>
          <div className="text-xs font-semibold text-violet-700">
            {viewers.length} {L("பேர் தேர்வு", "chosen")}
          </div>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm text-amber-900/70">
          {L(
            "மொத்த வரி, வசூல், நன்கொடை, திருப்பணி நிதி தொகைகள் — தேர்வு செய்தவர்களுக்கும் தலைமை நிர்வாகிக்கும் மட்டும் தெரியும். மற்றவர்களுக்கு மங்கலாக (🔒) தெரியும்; சதவீதமும் குடும்ப எண்ணிக்கையும் எல்லோருக்கும் தெரியும்.",
            "Total tax, collected, donation and temple-fund amounts are shown only to the people chosen here and the super admin. Others see them blurred (🔒); the % and family counts stay visible to all."
          )}
        </p>
        <label className="relative block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-900/40" />
          <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("பெயர் அல்லது போன் எண் தேடு (உறுப்பினர்களும்)", "Search name or phone (members too)")} />
        </label>
        <ul className="max-h-96 space-y-1.5 overflow-y-auto">
          {list.map((p) => {
            const on = viewers.includes(p.user_id);
            return (
              <li key={p.user_id}>
                <button
                  type="button"
                  onClick={() => toggle(p.user_id)}
                  className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left ring-1 transition ${on ? "bg-violet-50 ring-violet-300" : "bg-white ring-amber-100 hover:bg-amber-50"}`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${on ? "border-violet-600 bg-violet-600 text-white" : "border-amber-300"}`}>{on && <Check size={15} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-maroon-900">{p.display_name || p.phone}</span>
                    <span className="block truncate text-xs text-amber-900/55">
                      {p.phone} · {ROLE_LABEL[p.role] ? L(...ROLE_LABEL[p.role]) : p.role}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {!list.length && <li className="p-3 text-center text-sm text-amber-900/50">{L("யாரும் இல்லை", "No one found")}</li>}
        </ul>
      </div>
    </motion.section>
  );
}
