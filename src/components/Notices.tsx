"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, MessageCircle } from "lucide-react";
import { useApp } from "./Providers";
import { Modal } from "./ui";
import { KIND_STYLE, countdown, markRead, readIds, useNotices, type Notice } from "@/lib/notices";
import { fmtDate } from "@/lib/format";

function shareText(n: Notice) {
  return `${n.emoji || "📢"} *${n.title}*${n.body ? `\n\n${n.body}` : ""}${n.event_date ? `\n\n📅 ${fmtDate(n.event_date)}` : ""}\n\n— வாங்கப்பாளையம் திருக்கோவில்`;
}

export function NoticeCard({ n, big = false }: { n: Notice; big?: boolean }) {
  const { lang } = useApp();
  const k = KIND_STYLE[n.kind];
  const cd = countdown(n, lang);
  return (
    <div className={`rounded-2xl bg-white p-4 ring-1 ${n.kind === "urgent" ? "ring-red-200" : "ring-amber-100"}`}>
      <div className="flex items-start gap-3">
        <span className={big ? "text-5xl" : "text-3xl"}>{n.emoji || k.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${k.chip}`}>{k[lang]}</span>
            {cd && <span className="rounded-full bg-saffron-500 px-2 py-0.5 text-[11px] font-bold text-white">⏳ {cd}</span>}
          </div>
          <h4 className={`mt-1 font-display font-bold text-maroon-900 ${big ? "text-2xl" : "text-lg"}`}>{n.title}</h4>
          {n.body && <p className="mt-1 whitespace-pre-line text-sm text-amber-950/80">{n.body}</p>}
          <div className="mt-2 flex items-center justify-between text-[11px] text-amber-900/50">
            <span>{n.event_date ? `📅 ${fmtDate(n.event_date)}` : fmtDate(n.created_at)}</span>
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText(n))}`} target="_blank" className="flex items-center gap-1 font-semibold text-emerald-700">
              <MessageCircle size={14} /> Share
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Bell with unread badge. Opening the panel marks everything read. */
export function NoticeBell({ onOpen, open, light = false }: { onOpen: () => void; open: boolean; light?: boolean }) {
  const { session } = useApp();
  const { notices } = useNotices(!!session);
  const [read, setRead] = useState<string[]>([]);
  useEffect(() => setRead(readIds()), [notices, open]);
  const unread = notices.filter((n) => !read.includes(n.id)).length;
  return (
    <button onClick={onOpen} className={`relative rounded-full p-2 ${light ? "text-maroon-800 hover:bg-amber-100" : "hover:bg-white/10"}`} aria-label="notifications">
      <motion.span
        animate={unread ? { rotate: [0, -14, 12, -8, 6, 0] } : { rotate: 0 }}
        transition={{ repeat: unread ? Infinity : 0, repeatDelay: 3, duration: 0.8 }}
        className="block"
      >
        <Bell size={21} />
      </motion.span>
      <AnimatePresence>
        {unread > 0 && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white ring-2 ring-white"
          >
            {unread}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

/** Notices panel + one-time pop-up for important notices. Mount once. */
export function NoticeCenter({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const { session, lang } = useApp();
  const { notices } = useNotices(!!session);
  const [popup, setPopup] = useState<Notice | null>(null);

  useEffect(() => {
    const p = notices.find((n) => n.show_popup && !readIds().includes(n.id));
    if (p) setPopup(p);
  }, [notices]);

  useEffect(() => {
    if (open) markRead(notices.map((n) => n.id));
  }, [open, notices]);

  function closePopup() {
    if (popup) markRead([popup.id]);
    setPopup(null);
  }

  return (
    <>
      <Modal open={open} onClose={() => setOpen(false)} title={lang === "ta" ? "அறிவிப்புகள்" : "Notices"}>
        <div className="space-y-3">
          {notices.length === 0 && <p className="py-8 text-center text-amber-900/50">🪔 {lang === "ta" ? "புதிய அறிவிப்பு இல்லை" : "No notices"}</p>}
          {notices.map((n) => (
            <NoticeCard key={n.id} n={n} />
          ))}
        </div>
      </Modal>

      <AnimatePresence>
        {popup && (
          <motion.div className="fixed inset-0 z-[96] flex items-center justify-center bg-maroon-900/60 p-5 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closePopup}>
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ scale: 0.8, y: 40, rotate: -2 }}
              animate={{ scale: 1, y: 0, rotate: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 15 }}
              className="w-full max-w-md rounded-3xl bg-cream p-2 shadow-2xl"
            >
              <div className="temple-gradient rounded-t-[1.3rem] px-5 py-3 text-center font-display font-bold text-gold-300">
                🔔 {lang === "ta" ? "முக்கிய அறிவிப்பு" : "Important notice"}
              </div>
              <div className="p-3">
                <NoticeCard n={popup} big />
                <button onClick={closePopup} className="btn btn-primary mt-3 w-full">
                  {lang === "ta" ? "சரி, புரிந்தது 🙏" : "OK, got it 🙏"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
