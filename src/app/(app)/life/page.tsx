"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Pencil, Search, Settings2, Trash2 } from "lucide-react";
import { useApp } from "@/components/Providers";
import { Empty, ListSkeleton, Modal, PageHeader, Segmented } from "@/components/ui";
import { upcomingRites } from "@/components/Life";
import { supabase } from "@/lib/supabase";
import { makeMatcher } from "@/lib/search";
import { reloadLife, theettuLastDay, theettuLeft, useLife, THEETTU_DEFAULT, type LifeEvent, type TheettuCfg } from "@/lib/life";
import {
  NAKSHATRA,
  RASI,
  TAMIL_MONTHS,
  WEEKDAYS,
  birthInfo,
  deathInfo,
  isoToday,
  nextStarBirthday,
  nextThithi,
} from "@/lib/panchang";

type MemberLite = { id: string; name: string; ref_name: string | null; ref_number: string; kulam_id: number };
type KulamLite = { id: number; name: string };

type Form = {
  id?: number;
  kind: "death" | "birth";
  person_name: string;
  member_id: string | null;
  is_member: boolean;
  kulam_id: number | null;
  event_date: string;
  event_time: string;
  gender: "" | "male" | "female";
  age: string;
  relation: string;
  notes: string;
  theettu_days: string;
  show_notice: boolean;
};
const blank = (kind: "death" | "birth"): Form => ({
  kind,
  person_name: "",
  member_id: null,
  is_member: false,
  kulam_id: null,
  event_date: isoToday(),
  event_time: "",
  gender: "",
  age: "",
  relation: "",
  notes: "",
  theettu_days: "",
  show_notice: true,
});

const fmtD = (iso: string, lang: "ta" | "en") => {
  const [y, m, d] = iso.split("-").map(Number);
  return lang === "ta" ? `${d}/${m}/${y}` : new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
const fmtT = (t: string | null) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export default function LifePage() {
  const { lang, profile, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const role = profile?.role ?? "member";
  const boss = role === "super" || role === "admin";
  const canAdd = boss || role === "collector";
  const s = useLife();
  const [tab, setTab] = useState<"death" | "birth" | "theettu">("death");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [cfgEdit, setCfgEdit] = useState<TheettuCfg | null>(null);
  const [members, setMembers] = useState<MemberLite[]>([]);
  const [kulams, setKulams] = useState<KulamLite[]>([]);
  const [busy, setBusy] = useState(false);
  const today = isoToday();

  useEffect(() => {
    if (!canAdd) return;
    const sb = supabase();
    sb.from("members").select("id,name,ref_name,ref_number,kulam_id").eq("active", true).order("ref_number").limit(5000).then(({ data }) => setMembers((data || []) as MemberLite[]));
    sb.from("kulams").select("id,name").order("sort_order").then(({ data }) => setKulams((data || []) as KulamLite[]));
  }, [canAdd]);

  const list = useMemo(() => {
    if (!s) return [];
    const match = makeMatcher(q);
    return s.events
      .filter((e) => (tab === "theettu" ? theettuLeft(e, s.cfg) > 0 : e.kind === tab))
      .filter((e) => !q || match(e.person_name, e.family_label, e.kulam_name, e.relation));
  }, [s, tab, q]);

  const soon = useMemo(() => (s ? upcomingRites(s.events, today, 30) : []), [s, today]);
  const mayEdit = (e: LifeEvent) => boss || (!!profile && e.added_by === profile.user_id);

  async function save() {
    if (!form) return;
    if (!form.person_name.trim()) return toast(L("பெயரை எழுதவும்", "Please enter the name"), "error");
    if (!boss && !form.member_id && !form.kulam_id) return toast(L("குடும்பம் அல்லது குலத்தைத் தேர்ந்தெடுக்கவும்", "Choose the family or kulam"), "error");
    setBusy(true);
    const payload = {
      kind: form.kind,
      person_name: form.person_name.trim(),
      member_id: form.member_id,
      is_member: form.kind === "death" && !!form.member_id && form.is_member,
      kulam_id: form.member_id ? members.find((m) => m.id === form.member_id)?.kulam_id ?? null : form.kulam_id,
      event_date: form.event_date,
      event_time: form.event_time || null,
      gender: form.gender || null,
      age: form.age ? Number(form.age) : null,
      relation: form.relation.trim() || null,
      notes: form.notes.trim() || null,
      theettu_days: form.theettu_days === "" ? null : Number(form.theettu_days),
      show_notice: form.show_notice,
    };
    const sb = supabase();
    const { error } = form.id ? await sb.from("life_events").update(payload).eq("id", form.id) : await sb.from("life_events").insert(payload);
    setBusy(false);
    if (error) return toast(error.message, "error");
    toast(L("சேமிக்கப்பட்டது", "Saved"));
    setForm(null);
    setTab(form.kind);
    reloadLife();
  }

  async function remove(e: LifeEvent) {
    if (!confirm(L(`"${e.person_name}" பதிவை நீக்கவா? (மாற்ற வரலாற்றில் இருக்கும்)`, `Delete "${e.person_name}"? (It stays in the change history)`))) return;
    const { error } = await supabase().from("life_events").delete().eq("id", e.id);
    if (error) return toast(error.message, "error");
    toast(L("நீக்கப்பட்டது", "Deleted"));
    reloadLife();
  }

  async function saveCfg() {
    if (!cfgEdit) return;
    const { error } = await supabase().from("settings").upsert({ key: "theettu", value: JSON.stringify(cfgEdit) });
    if (error) return toast(error.message, "error");
    toast(L("சேமிக்கப்பட்டது", "Saved"));
    setCfgEdit(null);
    reloadLife();
  }

  function edit(e: LifeEvent) {
    setForm({
      id: e.id,
      kind: e.kind,
      person_name: e.person_name,
      member_id: e.member_id,
      is_member: e.is_member,
      kulam_id: e.kulam_id,
      event_date: e.event_date,
      event_time: e.event_time?.slice(0, 5) || "",
      gender: e.gender || "",
      age: e.age?.toString() || "",
      relation: e.relation || "",
      notes: e.notes || "",
      theettu_days: e.theettu_days?.toString() || "",
      show_notice: e.show_notice,
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={L("பிறப்பு / இறப்பு", "Births & Deaths")}
        subtitle={L("திதி · நட்சத்திரம் · தீட்டு நாட்கள்", "Thithi · birth star · theettu days")}
        actions={
          <>
            {role === "super" && (
              <button onClick={() => setCfgEdit(s?.cfg ?? THEETTU_DEFAULT)} className="rounded-2xl bg-white p-2.5 text-maroon-700 shadow-sm" aria-label="theettu settings">
                <Settings2 size={20} />
              </button>
            )}
            {canAdd && (
              <>
                <button onClick={() => setForm(blank("death"))} className="rounded-2xl bg-slate-700 px-3.5 py-2.5 text-sm font-bold text-white shadow">
                  ⚱️ {L("இறப்பு பதிவு", "Add death")}
                </button>
                <button onClick={() => setForm(blank("birth"))} className="rounded-2xl bg-gradient-to-r from-saffron-500 to-maroon-600 px-3.5 py-2.5 text-sm font-bold text-white shadow">
                  👶 {L("பிறப்பு பதிவு", "Add birth")}
                </button>
              </>
            )}
          </>
        }
      />

      {s?.missing && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {L("அமைப்பு தேவை: Supabase-இல் supabase/life-events.sql ஐ ஒருமுறை இயக்கவும்.", "Setup needed: run supabase/life-events.sql once in Supabase.")}
        </div>
      )}

      {soon.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 font-display text-lg font-bold text-maroon-800">🕯️ {L("வரும் 30 நாட்களில் காரியங்கள்", "Ceremonies in the next 30 days")}</h2>
          <ul className="divide-y divide-amber-100 text-sm">
            {soon.map((u, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="font-semibold text-maroon-900">{u.e.person_name}</span>
                  <span className="text-amber-900/65"> — {L(u.ta, u.en)}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${u.iso === today ? "bg-saffron-500 text-white" : "bg-amber-100 text-maroon-800"}`}>
                  {u.iso === today ? L("இன்று", "Today") : fmtD(u.iso, lang)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "death", label: L("⚱️ இறப்பு", "⚱️ Deaths") },
          { value: "birth", label: L("👶 பிறப்பு", "👶 Births") },
          { value: "theettu", label: L("🚫 தீட்டு உள்ளவை", "🚫 In theettu") },
        ]}
      />

      <label className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-white px-3 py-2.5">
        <Search size={18} className="text-amber-900/50" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("பெயர், குடும்பம், குலம் தேடு…", "Search name, family, kulam…")} className="w-full bg-transparent outline-none" />
      </label>

      {!s ? (
        <ListSkeleton rows={4} />
      ) : list.length === 0 ? (
        <Empty text={L("பதிவுகள் இல்லை", "Nothing here yet")} />
      ) : (
        <div className="space-y-3">
          {list.map((e) => (
            <EventCard key={e.id} e={e} cfg={s.cfg} canEdit={mayEdit(e)} onEdit={() => edit(e)} onDelete={() => remove(e)} />
          ))}
        </div>
      )}

      <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900/70">
        {L(
          "திதி, நட்சத்திரம், காரிய நாட்கள் ஆப்பால் கணக்கிடப்படுகின்றன (இறந்த நாள் = 1ஆம் நாள்; திவசம் = அதே தமிழ் மாதத்தில், அதே திதி மதியம் நிலவும் நாள்). ஊர் வழக்கப்படி வேறுபடலாம் — ஐயர் / பெரியவர்களிடம் உறுதி செய்யவும்.",
          "Thithi, star and ceremony days are worked out by the app (day of death = day 1; yearly thithi = the day in the same Tamil month when that tithi holds in the afternoon). Local custom may differ — please confirm with the priest / elders."
        )}
      </p>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.kind === "death" ? L("⚱️ இறப்பு பதிவு", "⚱️ Record a death") : L("👶 பிறப்பு பதிவு", "👶 Record a birth")}>
        {form && (
          <EventForm form={form} setForm={setForm} members={members} kulams={kulams} boss={boss} busy={busy} onSave={save} />
        )}
      </Modal>

      <Modal open={!!cfgEdit} onClose={() => setCfgEdit(null)} title={L("தீட்டு நாட்கள்", "Theettu days")}>
        {cfgEdit && (
          <div className="space-y-4">
            <Field label={L("இறப்பு — நாட்கள்", "Death — days")}>
              <input type="number" min={0} max={60} value={cfgEdit.death} onChange={(e) => setCfgEdit({ ...cfgEdit, death: Number(e.target.value) })} className="input" />
            </Field>
            <Field label={L("பிறப்பு — நாட்கள்", "Birth — days")}>
              <input type="number" min={0} max={60} value={cfgEdit.birth} onChange={(e) => setCfgEdit({ ...cfgEdit, birth: Number(e.target.value) })} className="input" />
            </Field>
            <Field label={L("யாருக்கு தீட்டு", "Who it applies to")}>
              <Segmented
                value={cfgEdit.scope}
                onChange={(v) => setCfgEdit({ ...cfgEdit, scope: v })}
                options={[
                  { value: "family", label: L("அந்தக் குடும்பம் மட்டும்", "That family only") },
                  { value: "kulam", label: L("முழு குலமும்", "Whole kulam") },
                ]}
              />
            </Field>
            <p className="text-xs text-amber-900/60">{L("0 என வைத்தால் தீட்டு காட்டப்படாது. ஒவ்வொரு பதிவிலும் தனியாகவும் மாற்றலாம்.", "0 turns theettu off. Each entry can also have its own number of days.")}</p>
            <button onClick={saveCfg} className="btn-primary w-full">{L("சேமி", "Save")}</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

function EventCard({ e, cfg, canEdit, onEdit, onDelete }: { e: LifeEvent; cfg: TheettuCfg; canEdit: boolean; onEdit: () => void; onDelete: () => void }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const today = isoToday();
  const left = theettuLeft(e, cfg);
  const last = theettuLastDay(e, cfg);
  const death = e.kind === "death";
  const d = useMemo(() => (death ? deathInfo(e.event_date, e.event_time) : null), [death, e.event_date, e.event_time]);
  const thithi = useMemo(() => (d ? nextThithi(d, e.event_date) : null), [d, e.event_date]);
  const b = useMemo(() => (!death ? birthInfo(e.event_date, e.event_time) : null), [death, e.event_date, e.event_time]);
  const starDay = useMemo(() => (b ? nextStarBirthday(b.nakshatra, b.tamil.month, e.event_date < today ? today : isoAddOne(e.event_date)) : null), [b, e.event_date, today]);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`card overflow-hidden ${death ? "border-l-4 border-slate-500" : "border-l-4 border-saffron-400"}`}>
      <div className="flex items-start gap-3 p-4">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${death ? "bg-slate-100" : "bg-orange-50"}`}>{death ? "🕯️" : e.gender === "female" ? "👧" : e.gender === "male" ? "👦" : "👶"}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-lg font-bold text-maroon-900">{e.person_name}</span>
            {e.age != null && <span className="text-sm text-amber-900/60">({e.age} {L("வயது", "yrs")})</span>}
            {left > 0 && (
              <span className="rounded-full bg-slate-700 px-2 py-0.5 text-[11px] font-bold text-white">
                {L(`தீட்டு · ${left} நாள்`, `Theettu · ${left}d`)}
              </span>
            )}
          </div>
          <div className="text-xs text-amber-900/65">
            {[e.relation, e.family_label, e.kulam_name && `${e.kulam_name} ${L("குலம்", "kulam")}`].filter(Boolean).join(" · ")}
          </div>
          <div className="mt-1 text-sm font-semibold text-maroon-800">
            {death ? "⚱️ " : "🎉 "}
            {fmtD(e.event_date, lang)} {e.event_time && `· ${fmtT(e.event_time)}`}
          </div>
        </div>
        {canEdit && (
          <div className="flex shrink-0 gap-1">
            <button onClick={onEdit} className="rounded-full p-2 text-amber-900/60 hover:bg-amber-100" aria-label="edit"><Pencil size={17} /></button>
            <button onClick={onDelete} className="rounded-full p-2 text-red-600 hover:bg-red-50" aria-label="delete"><Trash2 size={17} /></button>
          </div>
        )}
      </div>

      {d && (
        <div className="space-y-2 border-t border-amber-100 bg-slate-50/60 px-4 py-3 text-sm">
          <div className="text-amber-900/75">
            {L("திதி", "Thithi")}: <b className="text-maroon-900">{L(TAMIL_MONTHS[d.tamilMonth][0], TAMIL_MONTHS[d.tamilMonth][1])} · {L(d.tithi.waxing ? "வளர்பிறை" : "தேய்பிறை", d.tithi.waxing ? "waxing" : "waning")} {L(d.tithi.ta, d.tithi.en)}</b>
            {!e.event_time && <span className="text-xs text-amber-900/50"> ({L("நேரம் தெரியாததால் மதியம் கொண்டு", "time unknown — noon used")})</span>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {d.rites.map((r) => (
              <span key={r.iso} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.iso < today ? "bg-stone-100 text-stone-400 line-through" : r.iso === today ? "bg-saffron-500 text-white" : "bg-white text-maroon-800 ring-1 ring-amber-200"}`}>
                {L(r.ta, r.en)} · {fmtD(r.iso, lang)}
              </span>
            ))}
            {thithi && (
              <span className="rounded-full bg-maroon-600 px-2.5 py-1 text-xs font-semibold text-white">
                🪔 {L("ஆண்டு திவசம்", "Yearly thithi")} · {fmtD(thithi, lang)}
              </span>
            )}
          </div>
        </div>
      )}

      {b && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-amber-100 bg-orange-50/50 px-4 py-3 text-sm sm:grid-cols-3">
          <Info k={L("நட்சத்திரம்", "Star")} v={`${L(NAKSHATRA[b.nakshatra][0], NAKSHATRA[b.nakshatra][1])} · ${b.pada} ${L("பாதம்", "pada")}`} />
          <Info k={L("ராசி", "Rasi")} v={L(RASI[b.rasi][0], RASI[b.rasi][1])} />
          <Info k={L("லக்னம்", "Lagnam")} v={b.lagna == null ? L("நேரம் தேவை", "needs time") : L(RASI[b.lagna][0], RASI[b.lagna][1])} />
          <Info k={L("திதி", "Tithi")} v={`${L(b.tithi.waxing ? "வளர்பிறை" : "தேய்பிறை", b.tithi.waxing ? "Waxing" : "Waning")} ${L(b.tithi.ta, b.tithi.en)}`} />
          <Info k={L("தமிழ் தேதி", "Tamil date")} v={`${L(b.tamil.year, b.tamil.yearEn)} · ${L(TAMIL_MONTHS[b.tamil.month][0], TAMIL_MONTHS[b.tamil.month][1])} ${b.tamil.day} · ${L(WEEKDAYS[b.weekday][0], WEEKDAYS[b.weekday][1])}`} />
          {starDay && <Info k={L("அடுத்த நட்சத்திரப் பிறந்தநாள்", "Next star birthday")} v={fmtD(starDay, lang)} />}
          {!e.event_time && <div className="col-span-full text-xs text-amber-900/50">{L("பிறந்த நேரம் இல்லை — நட்சத்திரம் மதியம் 12 மணியைக் கொண்டு கணக்கிடப்பட்டது.", "No birth time — the star is worked out for 12 noon.")}</div>}
        </div>
      )}

      {(e.notes || (left > 0 && last)) && (
        <div className="border-t border-amber-100 px-4 py-2 text-xs text-amber-900/65">
          {left > 0 && last && <div>🚫 {L(`தீட்டு ${fmtD(last, lang)} வரை`, `Theettu till ${fmtD(last, lang)}`)}</div>}
          {e.notes && <div>📝 {e.notes}</div>}
        </div>
      )}
    </motion.div>
  );
}

const isoAddOne = (iso: string) => new Date(Date.parse(iso + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-amber-900/55">{k}</div>
      <div className="font-semibold text-maroon-900">{v}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-maroon-800">{label}</span>
      {children}
    </label>
  );
}

function EventForm({
  form,
  setForm,
  members,
  kulams,
  boss,
  busy,
  onSave,
}: {
  form: Form;
  setForm: (f: Form) => void;
  members: MemberLite[];
  kulams: KulamLite[];
  boss: boolean;
  busy: boolean;
  onSave: () => void;
}) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [mq, setMq] = useState("");
  const death = form.kind === "death";
  const picked = members.find((m) => m.id === form.member_id);
  const matches = useMemo(() => {
    if (!mq.trim()) return [];
    const match = makeMatcher(mq);
    return members.filter((m) => match(m.name, m.ref_number, m.ref_name)).slice(0, 8);
  }, [mq, members]);
  const set = (p: Partial<Form>) => setForm({ ...form, ...p });

  return (
    <div className="space-y-4">
      <Field label={death ? L("இறந்தவர் பெயர் *", "Name of the person *") : L("குழந்தையின் பெயர் *", "Baby's name *")}>
        <input value={form.person_name} onChange={(e) => set({ person_name: e.target.value })} className="input" placeholder={death ? "" : L("பெயர் வைக்கவில்லை எனில் 'குழந்தை'", "If not named yet, write 'Baby'")} />
      </Field>

      <Field label={L("குடும்பம் (உறுப்பினர்)", "Family (member)")}>
        {picked ? (
          <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-2.5 ring-1 ring-amber-200">
            <span className="text-sm font-semibold text-maroon-900">{picked.name} · {picked.ref_number}</span>
            <button onClick={() => set({ member_id: null, is_member: false })} className="text-xs font-bold text-red-600">{L("மாற்று", "Change")}</button>
          </div>
        ) : (
          <>
            <input value={mq} onChange={(e) => setMq(e.target.value)} className="input" placeholder={L("பெயர் அல்லது எண் தேடு…", "Search name or ref no…")} />
            {matches.length > 0 && (
              <ul className="mt-1 max-h-52 overflow-y-auto rounded-2xl bg-white shadow ring-1 ring-amber-200">
                {matches.map((m) => (
                  <li key={m.id}>
                    <button onClick={() => { set({ member_id: m.id, kulam_id: m.kulam_id }); setMq(""); }} className="w-full px-3 py-2 text-left text-sm hover:bg-amber-50">
                      <b>{m.name}</b> <span className="text-amber-900/60">· {m.ref_number}{m.ref_name ? ` · ${m.ref_name}` : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Field>

      {death && picked && (
        <label className="flex items-center gap-2 text-sm text-maroon-900">
          <input type="checkbox" checked={form.is_member} onChange={(e) => set({ is_member: e.target.checked, person_name: e.target.checked && !form.person_name ? picked.name : form.person_name })} className="h-5 w-5 accent-maroon-600" />
          {L("இறந்தவர் இந்த உறுப்பினரே", "The person who died is this member")}
        </label>
      )}

      {!picked && (
        <Field label={boss ? L("குலம் (விருப்பம்)", "Kulam (optional)") : L("குலம் *", "Kulam *")}>
          <select value={form.kulam_id ?? ""} onChange={(e) => set({ kulam_id: e.target.value ? Number(e.target.value) : null })} className="input">
            <option value="">—</option>
            {kulams.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={death ? L("இறந்த தேதி *", "Date of death *") : L("பிறந்த தேதி *", "Date of birth *")}>
          <input type="date" value={form.event_date} max={isoToday()} onChange={(e) => set({ event_date: e.target.value })} className="input" />
        </Field>
        <Field label={death ? L("நேரம் (திதிக்கு)", "Time (for thithi)") : L("பிறந்த நேரம் (நட்சத்திரம்)", "Birth time (for star)")}>
          <input type="time" value={form.event_time} onChange={(e) => set({ event_time: e.target.value })} className="input" />
        </Field>
      </div>

      {death ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label={L("வயது", "Age")}>
            <input type="number" min={0} max={130} value={form.age} onChange={(e) => set({ age: e.target.value })} className="input" />
          </Field>
          <Field label={L("உறவு", "Relation")}>
            <input value={form.relation} onChange={(e) => set({ relation: e.target.value })} className="input" placeholder={L("எ.கா. தந்தை", "e.g. father")} />
          </Field>
        </div>
      ) : (
        <Field label={L("பாலினம்", "Gender")}>
          <Segmented
            value={form.gender || "none"}
            onChange={(v) => set({ gender: v === "none" ? "" : (v as "male" | "female") })}
            options={[
              { value: "male", label: L("👦 ஆண்", "👦 Boy") },
              { value: "female", label: L("👧 பெண்", "👧 Girl") },
              { value: "none", label: "—" },
            ]}
          />
        </Field>
      )}

      <Field label={L("தீட்டு நாட்கள் (காலியாக விட்டால் வழக்கமானது)", "Theettu days (blank = usual)")}>
        <input type="number" min={0} max={60} value={form.theettu_days} onChange={(e) => set({ theettu_days: e.target.value })} className="input" />
      </Field>

      <Field label={L("குறிப்பு", "Notes")}>
        <textarea value={form.notes} onChange={(e) => set({ notes: e.target.value })} rows={2} className="input" placeholder={death ? L("எ.கா. அடக்கம் நேரம், இடம்", "e.g. funeral time, place") : ""} />
      </Field>

      <label className="flex items-center gap-2 text-sm text-maroon-900">
        <input type="checkbox" checked={form.show_notice} onChange={(e) => set({ show_notice: e.target.checked })} className="h-5 w-5 accent-maroon-600" />
        {L("ஊர் அறிவிப்பில் (ticker) காட்டு", "Show in the village notice ticker")}
      </label>

      <button disabled={busy} onClick={onSave} className="btn-primary w-full disabled:opacity-60">{busy ? L("சேமிக்கிறது…", "Saving…") : L("சேமி", "Save")}</button>
    </div>
  );
}
