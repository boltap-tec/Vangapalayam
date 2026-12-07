"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/Providers";
import { Empty, ListSkeleton, Modal, PageHeader, Segmented } from "@/components/ui";
import { NoticeCard } from "@/components/Notices";
import { supabase } from "@/lib/supabase";
import { KIND_STYLE, isLive, type Notice, type NoticeKind } from "@/lib/notices";
import { fmtDate, todayISO } from "@/lib/format";

const EMOJIS = ["📢", "🙏", "🪔", "🛕", "🎉", "🌼", "⚠️", "💰", "📅", "🔔", "🥁", "🍚"];

type Draft = Omit<Notice, "id" | "created_at"> & { id?: string };

const blank = (): Draft => ({
  title: "",
  body: "",
  emoji: "📢",
  kind: "info",
  event_date: null,
  show_ticker: true,
  show_popup: false,
  is_public: false,
  starts_on: todayISO(),
  ends_on: null,
  active: true,
});

/** Ready-made ideas to start from. */
const TEMPLATES: { label: string; d: Partial<Draft> }[] = [
  { label: "🪔 திருவிழா", d: { kind: "festival", emoji: "🪔", title: "திருவிழா அழைப்பு", body: "அனைவரும் குடும்பத்துடன் கலந்து கொண்டு அம்மன் அருள் பெறுமாறு அன்புடன் அழைக்கிறோம்.", show_popup: true, is_public: true } },
  { label: "💰 வரி நினைவூட்டல்", d: { kind: "info", emoji: "💰", title: "வரி செலுத்த நினைவூட்டல்", body: "நிலுவை வரியை தவணை முறையிலோ மொத்தமாகவோ செலுத்தி கோவில் பணிக்கு ஒத்துழைக்குமாறு கேட்டுக்கொள்கிறோம்." } },
  { label: "📅 கூட்டம்", d: { kind: "urgent", emoji: "📅", title: "ஊர் கூட்டம்", body: "கோவில் வரவு செலவு மற்றும் திருவிழா ஏற்பாடுகள் குறித்து கலந்தாலோசிக்க ஊர் கூட்டம் நடைபெறும்.", show_popup: true } },
  { label: "🙏 நன்றி", d: { kind: "thanks", emoji: "🙏", title: "அனைவருக்கும் நன்றி", body: "வரி மற்றும் நன்கொடை வழங்கிய அனைத்து குடும்பங்களுக்கும் கோவில் நிர்வாகத்தின் மனமார்ந்த நன்றி." } },
];

export default function NoticesPage() {
  const { t, profile, lang, toast } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Notice[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);

  useEffect(() => {
    if (profile && profile.role !== "super" && profile.role !== "admin") router.replace("/");
  }, [profile, router]);

  const load = () =>
    supabase().from("announcements").select("*").order("created_at", { ascending: false }).then(({ data, error }) => {
      if (error) toast(error.message, "error");
      setRows((data || []) as Notice[]);
    });
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || !draft.title.trim()) return;
    setBusy(true);
    const { id, ...row } = draft;
    const payload = { ...row, title: row.title.trim(), body: row.body?.trim() || null, event_date: row.event_date || null, ends_on: row.ends_on || null };
    const res = id
      ? await supabase().from("announcements").update(payload).eq("id", id)
      : await supabase().from("announcements").insert({ ...payload, created_by: profile?.user_id });
    setBusy(false);
    if (res.error) return toast(res.error.message, "error");
    toast(t("saved"));
    setDraft(null);
    load();
  }

  async function remove(n: Notice) {
    if (!confirm(`${n.title} — ${t("delete")}?`)) return;
    const { error } = await supabase().from("announcements").delete().eq("id", n.id);
    if (error) return toast(error.message, "error");
    load();
  }

  async function toggle(n: Notice) {
    await supabase().from("announcements").update({ active: !n.active }).eq("id", n.id);
    load();
  }

  return (
    <>
      <PageHeader
        title={t("notices")}
        subtitle={L("ஓடும் செய்தி, அறிவிப்பு மணி, பாப்-அப்", "Running ticker, bell & pop-ups")}
        actions={
          <button onClick={() => setDraft(blank())} className="btn btn-primary !py-2 text-sm">
            <Plus size={16} /> {L("புதிய அறிவிப்பு", "New notice")}
          </button>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {TEMPLATES.map((tp) => (
          <button key={tp.label} onClick={() => setDraft({ ...blank(), ...tp.d })} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-maroon-800 ring-1 ring-amber-200 hover:bg-amber-50">
            {tp.label}
          </button>
        ))}
      </div>

      {!rows ? (
        <ListSkeleton rows={3} />
      ) : rows.length === 0 ? (
        <Empty text={L("இன்னும் அறிவிப்பு இல்லை", "No notices yet")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((n, i) => (
            <motion.div key={n.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className={`card p-3 ${isLive(n) ? "" : "opacity-60"}`}>
              <NoticeCard n={n} />
              <div className="mt-3 flex flex-wrap items-center gap-1.5 px-1 text-[11px] font-semibold">
                <Flag on={isLive(n)} label={isLive(n) ? L("நேரலை", "Live") : L("நிறுத்தம்", "Off")} />
                <Flag on={n.show_ticker} label={L("ஓடும் செய்தி", "Ticker")} />
                <Flag on={n.show_popup} label={L("பாப்-அப்", "Pop-up")} />
                <Flag on={n.is_public} label={L("உள்நுழைவுக்கு முன்", "Before login")} />
                <span className="text-amber-900/50">{fmtDate(n.starts_on)}{n.ends_on ? ` → ${fmtDate(n.ends_on)}` : ""}</span>
                <span className="ml-auto flex gap-1">
                  <button onClick={() => toggle(n)} className="rounded-full px-2.5 py-1 ring-1 ring-amber-200 hover:bg-amber-50">{n.active ? L("நிறுத்து", "Turn off") : L("இயக்கு", "Turn on")}</button>
                  <button onClick={() => setDraft({ ...n })} className="rounded-full p-1.5 text-maroon-700 hover:bg-amber-100" aria-label="edit"><Pencil size={15} /></button>
                  <button onClick={() => remove(n)} className="rounded-full p-1.5 text-red-600 hover:bg-red-50" aria-label="delete"><Trash2 size={15} /></button>
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t("edit") : L("புதிய அறிவிப்பு", "New notice")}>
        {draft && (
          <form onSubmit={save} className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {EMOJIS.map((e) => (
                <button type="button" key={e} onClick={() => setDraft({ ...draft, emoji: e })} className={`h-10 w-10 rounded-xl text-xl ${draft.emoji === e ? "bg-saffron-100 ring-2 ring-saffron-500" : "bg-white ring-1 ring-amber-100"}`}>
                  {e}
                </button>
              ))}
            </div>
            <Segmented<NoticeKind>
              value={draft.kind}
              onChange={(v) => setDraft({ ...draft, kind: v })}
              options={(Object.keys(KIND_STYLE) as NoticeKind[]).map((k) => ({ value: k, label: KIND_STYLE[k][lang] }))}
            />
            <div>
              <label className="label">{L("தலைப்பு (ஓடும் செய்தியில் வரும்)", "Title (shown in ticker)")}</label>
              <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required maxLength={140} />
            </div>
            <div>
              <label className="label">{L("விவரம்", "Details")}</label>
              <textarea className="input min-h-24" value={draft.body || ""} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            </div>
            <div>
              <label className="label">{L("நிகழ்வு தேதி (கவுண்ட்டவுன்)", "Event date (countdown)")}</label>
              <input type="date" className="input" value={draft.event_date || ""} onChange={(e) => setDraft({ ...draft, event_date: e.target.value || null })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{L("தொடக்கம்", "Show from")}</label>
                <input type="date" className="input" value={draft.starts_on} onChange={(e) => setDraft({ ...draft, starts_on: e.target.value })} />
              </div>
              <div>
                <label className="label">{L("முடிவு", "Show until")}</label>
                <input type="date" className="input" value={draft.ends_on || ""} onChange={(e) => setDraft({ ...draft, ends_on: e.target.value || null })} />
              </div>
            </div>
            <div className="space-y-2 rounded-2xl bg-amber-50 p-3">
              <Toggle on={draft.show_ticker} set={(v) => setDraft({ ...draft, show_ticker: v })} label={L("மேலே ஓடும் செய்தியில் காட்டு", "Show in running ticker")} />
              <Toggle on={draft.show_popup} set={(v) => setDraft({ ...draft, show_popup: v })} label={L("திறக்கும்போது பாப்-அப் காட்டு (ஒருமுறை)", "Pop-up when app opens (once)")} />
              <Toggle on={draft.is_public} set={(v) => setDraft({ ...draft, is_public: v })} label={L("உள்நுழைவுக்கு முன்பும் காட்டு (அனைவருக்கும்)", "Also show before login (public)")} />
            </div>
            <p className="text-xs text-amber-900/60">{L("முன்னோட்டம்", "Preview")}:</p>
            <NoticeCard n={{ ...draft, id: "preview", created_at: new Date().toISOString() } as Notice} />
            <button className="btn btn-primary w-full" disabled={busy}>
              <Megaphone size={18} /> {t("save")}
            </button>
          </form>
        )}
      </Modal>
    </>
  );
}

function Flag({ on, label }: { on: boolean; label: string }) {
  return <span className={`rounded-full px-2 py-0.5 ${on ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-500 line-through"}`}>{label}</span>;
}

function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => set(!on)} className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-maroon-900">
      {label}
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-emerald-500" : "bg-gray-300"}`}>
        <motion.span layout className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow ${on ? "right-0.5" : "left-0.5"}`} />
      </span>
    </button>
  );
}
