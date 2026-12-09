"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Eye, EyeOff, Flag, Lock, Megaphone, Pencil, Send, Trash2, VolumeX } from "lucide-react";
import { useApp } from "@/components/Providers";
import { ListSkeleton, Segmented } from "@/components/ui";
import { BackLink } from "@/components/BackLink";
import { AskForm, RulesModal } from "@/components/AskForm";
import { supabase, photoUrl } from "@/lib/supabase";
import { STATUS, ago, canStillEdit, topic, RULES_KEY, type Question, type Reply } from "@/lib/board";

export default function QuestionPage() {
  const { id } = useParams<{ id: string }>();
  const qid = Number(id);
  const { lang, profile, toast } = useApp();
  const router = useRouter();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const role = profile?.role;
  const boss = role === "super" || role === "admin";
  const me = profile?.user_id;

  const [qn, setQn] = useState<Question | null | undefined>(undefined);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [metoo, setMetoo] = useState(false);
  const [reported, setReported] = useState<Set<string>>(new Set());
  const [muted, setMuted] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [editingQ, setEditingQ] = useState(false);
  const [editReply, setEditReply] = useState<{ id: number; body: string } | null>(null);
  const [rules, setRules] = useState(false);
  const [bigPhoto, setBigPhoto] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const [{ data: q }, { data: rs }, { data: mt }, { data: rp }] = await Promise.all([
      sb.from("questions").select("*").eq("id", qid).maybeSingle(),
      sb.from("replies").select("*").eq("question_id", qid).order("created_at"),
      sb.from("question_metoo").select("question_id").eq("question_id", qid).eq("user_id", me!),
      sb.from("post_reports").select("kind,post_id").eq("user_id", me!),
    ]);
    setQn((q as Question) || null);
    setReplies((rs || []) as Reply[]);
    setMetoo(!!mt?.length);
    setReported(new Set((rp || []).map((r) => `${r.kind}:${r.post_id}`)));
  }, [qid, me]);

  useEffect(() => {
    if (!me) return;
    load();
    supabase()
      .from("board_mutes")
      .select("until")
      .eq("user_id", me)
      .gt("until", new Date().toISOString())
      .maybeSingle()
      .then(({ data }) => setMuted(!!data));
  }, [me, load]);

  if (qn === undefined) return <ListSkeleton rows={4} />;
  if (qn === null)
    return (
      <>
        <BackLink href="/questions" label={L("கேள்விகள் & பிரச்சனைகள்", "Questions & Problems")} />
        <div className="card mt-4 p-6 text-center text-amber-900/70">{L("இந்தக் கேள்வி கிடைக்கவில்லை.", "This question was not found.")}</div>
      </>
    );

  const q = qn;
  const t = topic(q.topic);
  const s = STATUS[q.status];
  const mine = q.author === me;
  const ordered = [...replies].sort((a, b) => Number(b.official) - Number(a.official) || +new Date(a.created_at) - +new Date(b.created_at));
  const official = replies.find((r) => r.official && !r.hidden);
  const canReply = q.status !== "closed" && !muted && (!q.hidden || boss);

  async function act<T>(p: PromiseLike<{ error: { message: string } | null; data?: T }>, ok?: string) {
    const { error } = await p;
    if (error) {
      toast(error.message, "error");
      return false;
    }
    if (ok) toast(ok);
    await load();
    return true;
  }

  async function toggleMetoo() {
    await act(supabase().rpc("toggle_metoo", { qid: q.id }));
  }

  async function report(kind: "question" | "reply", pid: number) {
    if (!confirm(L("இதை விதிமீறல் என புகார் செய்யவா? 3 புகார்கள் வந்தால் மறைக்கப்படும்.", "Report this as breaking the rules? 3 reports hide it."))) return;
    await act(supabase().rpc("report_post", { p_kind: kind, p_id: pid }), L("நன்றி — நிர்வாகி பார்ப்பார்", "Thanks — an admin will check it"));
  }

  async function setStatus(v: Question["status"]) {
    await act(supabase().from("questions").update({ status: v }).eq("id", q.id));
  }

  async function hidePost(kind: "questions" | "replies", pid: number, hide: boolean) {
    let reason: string | null = null;
    if (hide) {
      reason = prompt(L("மறைக்க காரணம் (எ.கா. தனிப்பட்ட தாக்குதல்)", "Reason for hiding (e.g. personal attack)"), "");
      if (reason === null) return;
    }
    await act(supabase().from(kind).update({ hidden: hide, hidden_reason: hide ? reason || L("விதிமீறல்", "Against the rules") : null }).eq("id", pid), hide ? L("மறைக்கப்பட்டது", "Hidden") : L("மீண்டும் காட்டப்படுகிறது", "Visible again"));
  }

  async function mute(uid: string, name: string | null) {
    const d = prompt(L(`${name || ""} எத்தனை நாள் பதிவிடக் கூடாது? (7 அல்லது 30; 0 = நீக்கு)`, `Stop ${name || "this person"} posting for how many days? (7 or 30; 0 = un-mute)`), "7");
    if (d === null) return;
    const days = Math.max(0, Math.min(365, Number(d) || 0));
    await act(supabase().rpc("mute_user", { p_user: uid, p_days: days, p_reason: null }), days ? L(`${days} நாள் தடை`, `Muted for ${days} days`) : L("தடை நீக்கப்பட்டது", "Un-muted"));
  }

  async function makeNotice() {
    if (!official) return;
    if (!confirm(L("இந்த அதிகாரப்பூர்வ பதிலை அறிவிப்பாக செய்தி வரிசையில் வெளியிடவா?", "Publish this official answer as a notice in the news ticker?"))) return;
    await act(
      supabase().from("announcements").insert({ title: q.title, body: official.body, emoji: "💬", kind: "info", show_ticker: true, created_by: me }),
      L("அறிவிப்பு வெளியிடப்பட்டது 📢", "Notice published 📢")
    );
  }

  async function removeQuestion() {
    if (!confirm(L("இந்தக் கேள்வியை நீக்கவா?", "Delete this question?"))) return;
    const { error } = await supabase().from("questions").delete().eq("id", q.id);
    if (error) return toast(error.message, "error");
    toast(L("நீக்கப்பட்டது", "Deleted"));
    router.push("/questions");
  }

  async function send() {
    const body = text.trim();
    if (!body) return;
    if (!localStorage.getItem(RULES_KEY)) return setRules(true);
    setSending(true);
    const { error } = await supabase().from("replies").insert({ question_id: q.id, body });
    setSending(false);
    if (error) return toast(/row-level|policy/i.test(error.message) ? L("இப்போது பதில் அளிக்க முடியாது", "You can't reply right now") : error.message, "error");
    setText("");
    await load();
  }

  return (
    <>
      <BackLink href="/questions" label={L("கேள்விகள் & பிரச்சனைகள்", "Questions & Problems")} />

      {/* Question */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`card mt-3 p-5 ${q.hidden ? "border-l-4 border-red-400" : q.private ? "border-l-4 border-maroon-400" : ""}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${t[4]} text-maroon-900`}>
            {t[1]} {L(t[2], t[3])}
          </span>
          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${s[3]}`}>
            {s[0]} {L(s[1], s[2])}
          </span>
          {q.private && (
            <span className="flex items-center gap-1 rounded-full bg-maroon-50 px-2.5 py-1 text-xs font-bold text-maroon-700">
              <Lock size={12} /> {L("குழுவிற்கு மட்டும்", "Committee only")}
            </span>
          )}
        </div>

        {q.hidden && (
          <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
            <EyeOff size={14} className="mr-1 inline" />
            {L("இந்தக் கேள்வி மறைக்கப்பட்டுள்ளது", "This question is hidden")}
            {q.hidden_reason ? ` — ${q.hidden_reason === "reported" ? L("பலர் புகார் அளித்தனர்", "several people reported it") : q.hidden_reason}` : ""}.{" "}
            {mine && !boss && L("நிர்வாகி பார்த்த பின் மீண்டும் காட்டப்படலாம்.", "An admin may show it again after checking.")}
          </div>
        )}

        <h1 className="mt-3 font-display text-xl font-extrabold leading-snug text-maroon-900 md:text-2xl">{q.title}</h1>
        {q.body && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-amber-950/85">{q.body}</p>}
        {q.photo_path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl(q.photo_path)!} alt="" onClick={() => setBigPhoto(true)} className="mt-3 max-h-72 cursor-zoom-in rounded-2xl object-cover shadow" />
        )}
        <div className="mt-3 text-xs text-amber-900/60">
          {q.author_name || "—"}
          {q.author_kulam ? ` · ${q.author_kulam}` : ""} · {ago(q.created_at, lang)}
          {q.edited_at && ` · ${L("திருத்தப்பட்டது", "edited")}`}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={toggleMetoo}
            className={`btn !px-3 !py-1.5 text-sm ${metoo ? "!bg-saffron-500 !text-white" : "btn-ghost"}`}
            title={L("எனக்கும் இதே கேள்வி", "I have the same question")}
          >
            🙋 {L("எனக்கும்", "Me too")} {q.metoo > 0 && `· ${q.metoo}`}
          </motion.button>
          <span className="flex-1" />
          {mine && canStillEdit(q.created_at) && (
            <IconBtn onClick={() => setEditingQ(true)} title={L("திருத்து (15 நிமிடம்)", "Edit (15 min)")}>
              <Pencil size={16} />
            </IconBtn>
          )}
          {((mine && canStillEdit(q.created_at)) || role === "super") && (
            <IconBtn onClick={removeQuestion} title={L("நீக்கு", "Delete")}>
              <Trash2 size={16} className="text-red-600" />
            </IconBtn>
          )}
          {!mine &&
            (reported.has(`question:${q.id}`) ? (
              <span className="text-[11px] font-semibold text-amber-900/50">🚩 {L("புகார் அளித்தீர்கள்", "You reported")}</span>
            ) : (
              <IconBtn onClick={() => report("question", q.id)} title={L("புகார் செய்", "Report")}>
                <Flag size={16} className="text-amber-600" />
              </IconBtn>
            ))}
        </div>

        {boss && (
          <div className="mt-4 space-y-3 rounded-2xl bg-maroon-50/60 p-3 ring-1 ring-maroon-100">
            <div className="text-xs font-bold uppercase tracking-wide text-maroon-700">🛡️ {L("நிர்வாகி", "Admin")}</div>
            <Segmented
              value={q.status}
              onChange={setStatus}
              options={(["open", "answered", "closed"] as const).map((k) => ({ value: k, label: `${STATUS[k][0]} ${L(STATUS[k][1], STATUS[k][2])}` }))}
            />
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-ghost !px-3 !py-1.5 text-sm" onClick={() => hidePost("questions", q.id, !q.hidden)}>
                {q.hidden ? <Eye size={15} /> : <EyeOff size={15} />} {q.hidden ? L("மீண்டும் காட்டு", "Show again") : L("மறை", "Hide")}
                {q.reports > 0 && ` · 🚩${q.reports}`}
              </button>
              {role === "super" && !mine && (
                <button className="btn btn-ghost !px-3 !py-1.5 text-sm" onClick={() => mute(q.author, q.author_name)}>
                  <VolumeX size={15} /> {L("பதிவிட தடை", "Mute writer")}
                </button>
              )}
              {role === "super" && official && (
                <button className="btn btn-ghost !px-3 !py-1.5 text-sm" onClick={makeNotice}>
                  <Megaphone size={15} /> {L("அறிவிப்பாக்கு", "Make notice")}
                </button>
              )}
            </div>
          </div>
        )}
      </motion.div>

      {/* Replies */}
      <h2 className="mb-2 mt-6 flex items-center gap-2 text-sm font-bold text-maroon-800">
        💬 {L("பதில்கள்", "Replies")} · {replies.filter((r) => !r.hidden).length}
      </h2>
      <div className="space-y-2.5">
        <AnimatePresence initial={false}>
          {ordered.map((r) => {
            const own = r.author === me;
            return (
              <motion.div
                key={r.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`card p-4 ${r.official ? "bg-emerald-50/70 ring-2 ring-emerald-400" : ""} ${r.hidden ? "border-l-4 border-red-400 opacity-70" : ""}`}
              >
                {r.official && (
                  <div className="mb-1.5 flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <BadgeCheck size={15} /> {L("கோவில் குழுவின் அதிகாரப்பூர்வ பதில்", "Official answer by temple committee")}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-bold text-maroon-900">{r.author_name || "—"}</span>
                  {r.is_committee && <span className="rounded-full bg-gold-300 px-1.5 py-0.5 text-[10px] font-bold text-maroon-900">{L("குழு", "Committee")}</span>}
                  {r.author_kulam && <span className="text-amber-900/50">{r.author_kulam}</span>}
                  <span className="text-amber-900/50">
                    · {ago(r.created_at, lang)}
                    {r.edited_at && ` · ${L("திருத்தப்பட்டது", "edited")}`}
                  </span>
                </div>
                {r.hidden && (
                  <div className="mt-1 text-xs font-semibold text-red-700">
                    <EyeOff size={12} className="mr-1 inline" />
                    {L("மறைக்கப்பட்டது", "Hidden")}
                    {r.hidden_reason ? ` — ${r.hidden_reason === "reported" ? L("பலர் புகார் அளித்தனர்", "several people reported it") : r.hidden_reason}` : ""}
                  </div>
                )}
                {editReply?.id === r.id ? (
                  <div className="mt-2 space-y-2">
                    <textarea className="input min-h-[70px]" value={editReply.body} onChange={(e) => setEditReply({ id: r.id, body: e.target.value })} />
                    <div className="flex gap-2">
                      <button className="btn btn-ghost !py-1.5 text-sm" onClick={() => setEditReply(null)}>
                        {L("ரத்து", "Cancel")}
                      </button>
                      <button
                        className="btn btn-primary !py-1.5 text-sm"
                        onClick={async () => {
                          if (await act(supabase().from("replies").update({ body: editReply.body.trim() }).eq("id", r.id))) setEditReply(null);
                        }}
                      >
                        {L("சேமி", "Save")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-amber-950/85">{r.body}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                  {boss && !r.hidden && (
                    <button
                      onClick={() => act(supabase().from("replies").update({ official: !r.official }).eq("id", r.id), r.official ? undefined : L("அதிகாரப்பூர்வ பதிலாக குறிக்கப்பட்டது ✅", "Marked as official answer ✅"))}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${r.official ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-emerald-700 ring-emerald-300"}`}
                    >
                      ✅ {r.official ? L("அதிகாரப்பூர்வம்", "Official") : L("அதிகாரப்பூர்வமாக்கு", "Mark official")}
                    </button>
                  )}
                  {boss && (
                    <IconBtn small onClick={() => hidePost("replies", r.id, !r.hidden)} title={r.hidden ? L("மீண்டும் காட்டு", "Show again") : L("மறை", "Hide")}>
                      {r.hidden ? <Eye size={14} /> : <EyeOff size={14} />}
                    </IconBtn>
                  )}
                  {role === "super" && !own && (
                    <IconBtn small onClick={() => mute(r.author, r.author_name)} title={L("பதிவிட தடை", "Mute writer")}>
                      <VolumeX size={14} />
                    </IconBtn>
                  )}
                  {own && canStillEdit(r.created_at) && editReply?.id !== r.id && (
                    <IconBtn small onClick={() => setEditReply({ id: r.id, body: r.body })} title={L("திருத்து (15 நிமிடம்)", "Edit (15 min)")}>
                      <Pencil size={14} />
                    </IconBtn>
                  )}
                  {((own && canStillEdit(r.created_at)) || role === "super") && (
                    <IconBtn
                      small
                      onClick={() => {
                        if (confirm(L("இந்தப் பதிலை நீக்கவா?", "Delete this reply?"))) act(supabase().from("replies").delete().eq("id", r.id), L("நீக்கப்பட்டது", "Deleted"));
                      }}
                      title={L("நீக்கு", "Delete")}
                    >
                      <Trash2 size={14} className="text-red-600" />
                    </IconBtn>
                  )}
                  {!own &&
                    (reported.has(`reply:${r.id}`) ? (
                      <span className="text-[11px] font-semibold text-amber-900/50">🚩 {L("புகார் அளித்தீர்கள்", "Reported")}</span>
                    ) : (
                      <IconBtn small onClick={() => report("reply", r.id)} title={L("புகார் செய்", "Report")}>
                        <Flag size={14} className="text-amber-600" />
                      </IconBtn>
                    ))}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {replies.length === 0 && <div className="card p-5 text-center text-sm text-amber-900/60">{L("இன்னும் பதில்கள் இல்லை.", "No replies yet.")}</div>}
      </div>

      {/* Reply box */}
      <div className="card sticky bottom-24 z-10 mt-4 p-3 md:bottom-4">
        {canReply ? (
          <div className="flex items-end gap-2">
            <textarea
              className="input min-h-[44px] flex-1 resize-none"
              rows={text.split("\n").length > 1 ? 3 : 1}
              maxLength={3000}
              placeholder={boss ? L("பதில் எழுதுங்கள் (குழு)…", "Write a reply (committee)…") : L("பதில் எழுதுங்கள்…", "Write a reply…")}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="btn btn-primary !px-4" disabled={sending || !text.trim()} onClick={send} aria-label={L("அனுப்பு", "Send")}>
              <Send size={18} />
            </button>
          </div>
        ) : (
          <div className="text-center text-sm text-amber-900/60">
            {muted ? `🔇 ${L("நீங்கள் தற்போது பதிவிட முடியாது", "You can't post right now")}` : q.status === "closed" ? `⚪ ${L("இந்தக் கேள்வி முடிக்கப்பட்டது", "This question is closed")}` : `🔒 ${L("பதில் அளிக்க முடியாது", "Replies are off")}`}
          </div>
        )}
      </div>

      <RulesModal
        open={rules}
        onClose={() => setRules(false)}
        onAgree={() => {
          setRules(false);
          send();
        }}
      />
      {editingQ && (
        <AskForm
          open
          edit={q}
          onClose={() => setEditingQ(false)}
          onSaved={() => {
            setEditingQ(false);
            load();
          }}
        />
      )}
      <AnimatePresence>
        {bigPhoto && q.photo_path && (
          <motion.div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setBigPhoto(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(q.photo_path)!} alt="" className="max-h-full max-w-full rounded-xl" />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function IconBtn({ onClick, title, small, children }: { onClick: () => void; title: string; small?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={title} aria-label={title} className={`rounded-full bg-white text-maroon-700 shadow-sm ring-1 ring-amber-200 transition hover:bg-amber-50 active:scale-90 ${small ? "p-1.5" : "p-2"}`}>
      {children}
    </button>
  );
}
