"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { EyeOff, Lock, MessageSquare, MessageSquarePlus, Search } from "lucide-react";
import { useApp } from "@/components/Providers";
import { Empty, ListSkeleton, PageHeader, Segmented } from "@/components/ui";
import { AskForm, RulesModal } from "@/components/AskForm";
import { supabase } from "@/lib/supabase";
import { makeMatcher } from "@/lib/search";
import { STATUS, TOPICS, ago, seenKey, topic, RULES_KEY, type Question } from "@/lib/board";

type StatusF = "all" | "open" | "answered" | "closed";
type Sort = "recent" | "metoo";

const lastVisit: Record<string, { prev: number; at: number }> = {};

export default function QuestionsPage() {
  const { lang, profile } = useApp();
  const router = useRouter();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const boss = profile?.role === "super" || profile?.role === "admin";
  const me = profile?.user_id;

  const [rows, setRows] = useState<Question[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [muted, setMuted] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [tp, setTp] = useState("all");
  const [st, setSt] = useState<StatusF>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [mineOnly, setMineOnly] = useState(false);
  const [asking, setAsking] = useState(false);
  const [rules, setRules] = useState(false);
  const [seen, setSeen] = useState(0);

  useEffect(() => {
    if (!me) return;
    // Remember when the board was last opened; questions of mine with newer
    // activity get a "new reply" dot, and the menu badge resets.
    // Read the previous visit once per opening (setup can run twice in a row).
    const c = lastVisit[me];
    if (!c || Date.now() - c.at > 5000) lastVisit[me] = { prev: Number(localStorage.getItem(seenKey(me)) || 0), at: Date.now() };
    setSeen(lastVisit[me].prev);
    localStorage.setItem(seenKey(me), String(Date.now()));
    window.dispatchEvent(new Event("vg-board-seen"));
    const sb = supabase();
    sb.from("questions")
      .select("*")
      .order("last_activity", { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (error) {
          setMissing(true);
          setRows([]);
          return;
        }
        setRows((data || []) as Question[]);
      });
    sb.from("board_mutes")
      .select("until")
      .eq("user_id", me)
      .gt("until", new Date().toISOString())
      .maybeSingle()
      .then(({ data }) => setMuted(data?.until ?? null));
  }, [me]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    (rows || []).forEach((r) => (c[r.topic] = (c[r.topic] || 0) + 1));
    return c;
  }, [rows]);

  const list = useMemo(() => {
    if (!rows) return [];
    const match = makeMatcher(q);
    return rows
      .filter((r) => (tp === "all" ? true : tp === "private" ? r.private : tp === "hidden" ? r.hidden : r.topic === tp))
      .filter((r) => st === "all" || r.status === st)
      .filter((r) => !mineOnly || r.author === me)
      .filter((r) => match(r.title, r.body, r.author_name, r.author_kulam))
      .sort((a, b) => (sort === "metoo" ? b.metoo - a.metoo : 0) || +new Date(b.last_activity) - +new Date(a.last_activity));
  }, [rows, q, tp, st, sort, mineOnly, me]);

  function ask() {
    if (localStorage.getItem(RULES_KEY)) setAsking(true);
    else setRules(true);
  }

  const privateCount = (rows || []).filter((r) => r.private).length;
  const hiddenCount = (rows || []).filter((r) => r.hidden).length;

  return (
    <>
      <PageHeader
        title={`💬 ${L("கேள்விகள் & பிரச்சனைகள்", "Questions & Problems")}`}
        subtitle={L("கோவில் & ஊர் பற்றிய கேள்விகளும் பிரச்சனைகளும் — கேளுங்கள், பதில் சொல்லுங்கள்", "Questions and problems about our temple & village — ask and answer")}
        actions={
          !missing && (
            <button className="btn btn-primary" onClick={ask} disabled={!!muted}>
              <MessageSquarePlus size={18} /> {L("கேள்வி கேள்", "Ask")}
            </button>
          )
        }
      />

      {muted && (
        <div className="card mb-4 border-l-4 border-red-400 p-4 text-sm text-red-700">
          🔇 {L(`${new Date(muted).toLocaleDateString("en-IN")} வரை நீங்கள் பதிவிட முடியாது. படிக்கலாம்.`, `You can't post until ${new Date(muted).toLocaleDateString("en-IN")}. You can still read.`)}
        </div>
      )}

      {!rows ? (
        <ListSkeleton />
      ) : missing ? (
        <div className="card p-5 text-sm text-amber-900/80">
          💬 {L("கேள்விகள் & பிரச்சனைகள் பகுதி இன்னும் இயக்கப்படவில்லை.", "Questions & Problems is not switched on yet.")}{" "}
          {boss && L("Supabase SQL Editor-இல் supabase/questions.sql ஐ ஒருமுறை இயக்கவும்.", "Run supabase/questions.sql once in the Supabase SQL Editor.")}
        </div>
      ) : (
        <>
          <div className="card mb-4 space-y-3 p-4">
            <div className="relative">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-900/40" />
              <input className="input !pl-10 !py-2" placeholder={L("கேள்விகளில் தேடு…", "Search questions…")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <Chip active={tp === "all"} onClick={() => setTp("all")}>
                {L("அனைத்தும்", "All")} · {rows.length}
              </Chip>
              {TOPICS.filter((t) => counts[t[0]]).map((t) => (
                <Chip key={t[0]} active={tp === t[0]} onClick={() => setTp(t[0])}>
                  {t[1]} {L(t[2], t[3])} · {counts[t[0]]}
                </Chip>
              ))}
              {boss && privateCount > 0 && (
                <Chip active={tp === "private"} onClick={() => setTp("private")}>
                  🔒 {L("தனிப்பட்டவை", "Private")} · {privateCount}
                </Chip>
              )}
              {boss && hiddenCount > 0 && (
                <Chip active={tp === "hidden"} onClick={() => setTp("hidden")} warn>
                  🚩 {L("மறைக்கப்பட்டவை", "Hidden")} · {hiddenCount}
                </Chip>
              )}
            </div>
            <Segmented
              value={st}
              onChange={setSt}
              options={[
                { value: "all", label: L("அனைத்தும்", "All") },
                { value: "open", label: `🟡 ${L(STATUS.open[1], STATUS.open[2])}` },
                { value: "answered", label: `🟢 ${L("பதில் உண்டு", "Answered")}` },
                { value: "closed", label: `⚪ ${L(STATUS.closed[1], STATUS.closed[2])}` },
              ]}
            />
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <Chip active={sort === "recent"} onClick={() => setSort("recent")}>
                🕒 {L("புதியவை", "Latest")}
              </Chip>
              <Chip active={sort === "metoo"} onClick={() => setSort("metoo")}>
                🙋 {L("அதிகம் கேட்கப்பட்டவை", "Most asked")}
              </Chip>
              <Chip active={mineOnly} onClick={() => setMineOnly(!mineOnly)}>
                👤 {L("என் கேள்விகள்", "My questions")}
              </Chip>
            </div>
          </div>

          {list.length === 0 ? (
            rows.length === 0 ? (
              <div className="card flex flex-col items-center gap-3 p-8 text-center">
                <MessageSquare size={40} className="text-saffron-500" />
                <p className="text-amber-900/70">{L("இன்னும் கேள்விகள் இல்லை. முதல் கேள்வியைக் கேளுங்கள்!", "No questions yet. Ask the first one!")}</p>
                {!muted && (
                  <button className="btn btn-primary" onClick={ask}>
                    <MessageSquarePlus size={18} /> {L("கேள்வி கேள்", "Ask")}
                  </button>
                )}
              </div>
            ) : (
              <Empty text={L("எதுவும் கிடைக்கவில்லை", "Nothing found")} />
            )
          ) : (
            <div className="space-y-3">
              {list.map((r, i) => {
                const t = topic(r.topic);
                const s = STATUS[r.status];
                const fresh = r.author === me && seen > 0 && new Date(r.last_activity).getTime() > seen && r.reply_count > 0;
                return (
                  <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.02 }}>
                    <Link
                      href={`/questions/${r.id}`}
                      className={`card flex items-start gap-3 p-4 transition hover:shadow-md ${r.hidden ? "border-l-4 border-red-400 opacity-70" : r.private ? "border-l-4 border-maroon-400" : ""}`}
                    >
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl ${t[4]}`}>{t[1]}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${s[3]}`}>
                            {s[0]} {L(s[1], s[2])}
                          </span>
                          {r.private && (
                            <span className="flex items-center gap-0.5 rounded-full bg-maroon-50 px-2 py-0.5 text-[10px] font-bold text-maroon-700">
                              <Lock size={10} /> {L("குழுவிற்கு மட்டும்", "Committee only")}
                            </span>
                          )}
                          {r.hidden && (
                            <span className="flex items-center gap-0.5 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                              <EyeOff size={10} /> {L("மறைக்கப்பட்டது", "Hidden")}
                            </span>
                          )}
                          {fresh && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">🔔 {L("புதிய பதில்", "New reply")}</span>}
                        </div>
                        <div className="mt-1 font-bold leading-snug text-maroon-900">{r.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-amber-900/60">
                          <span>
                            {r.author_name || "—"}
                            {r.author_kulam ? ` · ${r.author_kulam}` : ""}
                          </span>
                          <span>{ago(r.created_at, lang)}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 text-xs font-bold">
                        <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-amber-900 ring-1 ring-amber-200">💬 {r.reply_count}</span>
                        {r.metoo > 0 && <span className="flex items-center gap-1 rounded-full bg-saffron-50 px-2 py-1 text-saffron-800 ring-1 ring-saffron-200">🙋 {r.metoo}</span>}
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          )}
        </>
      )}

      <RulesModal
        open={rules}
        onClose={() => setRules(false)}
        onAgree={() => {
          setRules(false);
          setAsking(true);
        }}
      />
      {asking && <AskForm open onClose={() => setAsking(false)} onSaved={(id) => router.push(`/questions/${id}`)} />}
    </>
  );
}

function Chip({ active, onClick, warn, children }: { active: boolean; onClick: () => void; warn?: boolean; children: React.ReactNode }) {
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
