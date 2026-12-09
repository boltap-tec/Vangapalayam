"use client";

import { useRef, useState } from "react";
import { Camera, Lock, X } from "lucide-react";
import { useApp } from "./Providers";
import { Modal } from "./ui";
import { supabase, photoUrl } from "@/lib/supabase";
import { TOPICS, compressPhoto, RULES_KEY, type Question } from "@/lib/board";

/** Board rules, shown once before someone's first post. */
export function RulesModal({ open, onAgree, onClose }: { open: boolean; onAgree: () => void; onClose: () => void }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const rules: [string, string, string][] = [
    ["🙏", "மரியாதையுடன் எழுதுங்கள் — தனிப்பட்ட தாக்குதல் வேண்டாம்", "Be respectful — no personal attacks"],
    ["🛕", "கோவில் மற்றும் ஊர் விஷயங்கள் மட்டும்", "Only temple and village matters"],
    ["🚫", "அரசியல், சாதி, குடும்பச் சண்டை வேண்டாம்", "No politics, caste or family quarrels"],
    ["🪪", "உங்கள் உண்மையான பெயர் காட்டப்படும்", "Your real name is shown with every post"],
    ["⏱️", "15 நிமிடத்திற்குள் மட்டுமே திருத்தலாம்", "You can edit only within 15 minutes"],
    ["🚩", "3 புகார்கள் வந்தால் பதிவு மறைக்கப்படும்", "3 reports hide a post until an admin checks it"],
  ];
  return (
    <Modal open={open} onClose={onClose} title={L("கேள்விகள் & பிரச்சனைகள் — விதிகள்", "Questions & Problems — rules")}>
      <ul className="space-y-2.5">
        {rules.map(([i, ta, en]) => (
          <li key={en} className="flex items-start gap-3 rounded-xl bg-white p-3 text-sm text-maroon-900 shadow-sm">
            <span className="text-lg leading-none">{i}</span>
            <span>{L(ta, en)}</span>
          </li>
        ))}
      </ul>
      <button
        className="btn btn-primary mt-4 w-full"
        onClick={() => {
          localStorage.setItem(RULES_KEY, "1");
          onAgree();
        }}
      >
        {L("ஒப்புக்கொள்கிறேன்", "I agree")}
      </button>
    </Modal>
  );
}

/** Ask a new question, or edit one's own question within 15 minutes. */
export function AskForm({ open, onClose, onSaved, edit }: { open: boolean; onClose: () => void; onSaved: (id: number) => void; edit?: Question | null }) {
  const { lang, profile, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [topicKey, setTopic] = useState(edit?.topic ?? "");
  const [title, setTitle] = useState(edit?.title ?? "");
  const [body, setBody] = useState(edit?.body ?? "");
  const [priv, setPriv] = useState(edit?.private ?? false);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [keepPhoto, setKeepPhoto] = useState(!!edit?.photo_path);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const preview = photo ? URL.createObjectURL(photo) : keepPhoto && edit?.photo_path ? photoUrl(edit.photo_path) : null;

  async function save() {
    if (!topicKey) return toast(L("தலைப்பு வகையைத் தேர்ந்தெடுக்கவும்", "Choose a topic"), "error");
    if (title.trim().length < 3) return toast(L("உங்கள் கேள்வி அல்லது பிரச்சனையை எழுதவும்", "Write your question or problem"), "error");
    setBusy(true);
    try {
      const sb = supabase();
      let photo_path = keepPhoto ? edit?.photo_path ?? null : null;
      if (photo) {
        photo_path = `questions/${profile!.user_id}/${Date.now()}.jpg`;
        const { error } = await sb.storage.from("photos").upload(photo_path, photo, { contentType: "image/jpeg" });
        if (error) throw error;
      }
      const row = { topic: topicKey, title: title.trim(), body: body.trim() || null, private: priv, photo_path };
      if (edit) {
        const { error } = await sb.from("questions").update(row).eq("id", edit.id);
        if (error) throw error;
        toast(L("மாற்றம் சேமிக்கப்பட்டது", "Changes saved"));
        onSaved(edit.id);
      } else {
        const { data, error } = await sb.from("questions").insert(row).select("id").single();
        if (error) throw error;
        toast(priv ? L("குழுவிற்கு அனுப்பப்பட்டது 🔒", "Sent to the committee 🔒") : L("கேள்வி பதிவிடப்பட்டது 🙏", "Question posted 🙏"));
        onSaved(data.id as number);
      }
    } catch (e) {
      const m = (e as Error).message || "";
      toast(/row-level|policy/i.test(m) ? L("இப்போது பதிவிட அனுமதி இல்லை", "You can't post right now") : m, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={edit ? L("கேள்வியைத் திருத்து", "Edit question") : L("கேள்வி / பிரச்சனை", "Question / problem")}>
      <div className="space-y-3">
        <div>
          <span className="label">{L("வகை", "Topic")} *</span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {TOPICS.map((tp) => (
              <button
                key={tp[0]}
                type="button"
                onClick={() => setTopic(tp[0])}
                className={`flex items-center gap-1.5 rounded-xl px-2 py-2 text-left text-xs font-semibold ring-1 transition ${topicKey === tp[0] ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}
              >
                <span className="text-base">{tp[1]}</span> <span className="min-w-0">{L(tp[2], tp[3])}</span>
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="label">{L("உங்கள் கேள்வி அல்லது பிரச்சனை", "Your question or problem")} *</span>
          <input className="input" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={L("எ.கா. கோவில் அருகே தெரு விளக்கு எரியவில்லை", "e.g. Street light near the temple is not working")} />
        </label>
        <label className="block">
          <span className="label">{L("விவரம்", "Details")}</span>
          <textarea className="input min-h-[90px]" maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={L("எங்கே, எப்போதிலிருந்து, என்ன நடக்கிறது — விவரமாக எழுதுங்கள்", "Where, since when, what is happening — add details")} />
        </label>

        <div>
          <span className="label">{L("புகைப்படம் (ஒன்று மட்டும்)", "Photo (one only)")}</span>
          {preview ? (
            <div className="relative inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="" className="h-32 rounded-xl object-cover shadow" />
              <button
                type="button"
                onClick={() => {
                  setPhoto(null);
                  setKeepPhoto(false);
                }}
                className="absolute -right-2 -top-2 rounded-full bg-red-600 p-1 text-white shadow"
                aria-label="remove photo"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => file.current?.click()}>
              <Camera size={18} /> {L("புகைப்படம் சேர்", "Add photo")}
            </button>
          )}
          <input
            ref={file}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                setPhoto(await compressPhoto(f));
              } catch {
                toast(L("புகைப்படத்தைத் திறக்க முடியவில்லை", "Could not open that photo"), "error");
              }
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => setPriv(!priv)}
          className={`flex w-full items-start gap-3 rounded-xl p-3 text-left ring-1 transition ${priv ? "bg-maroon-50 ring-maroon-300" : "bg-white ring-amber-200"}`}
        >
          <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded ${priv ? "bg-maroon-600 text-white" : "ring-2 ring-amber-300"}`}>{priv && "✓"}</span>
          <span>
            <span className="flex items-center gap-1 text-sm font-bold text-maroon-900">
              <Lock size={14} /> {L("குழுவிடம் தனிப்பட்ட முறையில் கேள்", "Ask the committee privately")}
            </span>
            <span className="block text-xs text-amber-900/60">{L("நீங்களும் நிர்வாகிகளும் மட்டுமே பார்க்க முடியும் — பணம் தொடர்பான கேள்விகளுக்கு", "Only you and the admins can see it — for money matters")}</span>
          </span>
        </button>

        <div className="flex gap-2 pt-1">
          <button className="btn btn-ghost flex-1" onClick={onClose}>
            {L("ரத்து", "Cancel")}
          </button>
          <button className="btn btn-primary flex-1" disabled={busy} onClick={save}>
            {busy ? "…" : edit ? L("சேமி", "Save") : L("பதிவிடு", "Post")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
