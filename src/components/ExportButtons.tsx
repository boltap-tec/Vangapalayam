"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "./Providers";
import type { ExportKind } from "@/lib/data";

/** Red document with a folded corner and "PDF" on it — the familiar PDF-file look. */
export function PdfIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 40 48" aria-hidden="true">
      <path d="M4 2h22l10 10v32a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#e5252a" />
      <path d="M26 2v8a2 2 0 0 0 2 2h8z" fill="#f59b9d" />
      <path d="M9 16h14M9 21h20M9 26h20" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".9" />
      <rect x="2" y="34" width="34" height="11" rx="1" fill="#b3161b" />
      <text x="19" y="42.6" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" fontFamily="Arial, Helvetica, sans-serif">PDF</text>
    </svg>
  );
}

/** Green spreadsheet document to match. */
export function XlsIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 40 48" aria-hidden="true">
      <path d="M4 2h22l10 10v32a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#1d8a4e" />
      <path d="M26 2v8a2 2 0 0 0 2 2h8z" fill="#8fd1ab" />
      <path d="M9 15h20v16H9zM9 20.3h20M9 25.6h20M15.7 15v16M22.3 15v16" fill="none" stroke="#fff" strokeWidth="1.6" opacity=".9" />
      <rect x="2" y="34" width="34" height="11" rx="1" fill="#136338" />
      <text x="19" y="42.6" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff" fontFamily="Arial, Helvetica, sans-serif">XLS</text>
    </svg>
  );
}

/** Excel + PDF export pair. `compact` = icon-only buttons for cards. */
export type ExportChoice = { value: string; label: string; hint?: string };

/**
 * Excel + PDF buttons. With `choices`, tapping a button first opens a small
 * menu (e.g. "Pending only" / "Full list") and passes the pick to onExport.
 */
export function ExportButtons({
  onExport,
  label,
  compact,
  choices,
}: {
  onExport: (kind: ExportKind, choice?: string) => Promise<unknown> | unknown;
  label?: string;
  compact?: boolean;
  choices?: ExportChoice[];
}) {
  const { toast } = useApp();
  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [menu, setMenu] = useState<ExportKind | null>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number }>({ right: 0 });
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  function open(k: ExportKind) {
    if (menu === k) return setMenu(null);
    // Fixed position over the page, so cards below can't cover it.
    const r = box.current!.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - r.right);
    setPos(window.innerHeight - r.bottom < 200 ? { bottom: window.innerHeight - r.top + 8, right } : { top: r.bottom + 8, right });
    setMenu(k);
  }
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (!box.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) setMenu(null);
    };
    const shut = () => setMenu(null);
    document.addEventListener("pointerdown", close);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [menu]);
  async function run(k: ExportKind, choice?: string) {
    if (busy) return;
    setMenu(null);
    setBusy(k);
    try {
      await onExport(k, choice);
    } catch (e) {
      toast((e as Error).message || "Export failed", "error");
    } finally {
      setBusy(null);
    }
  }
  const spin = <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} className="h-4 w-4 rounded-full border-2 border-current/30 border-t-current" />;
  const btn = (k: ExportKind) => (
    <button
      key={k}
      type="button"
      onClick={() => (choices?.length ? open(k) : run(k))}
      disabled={!!busy}
      aria-label={`${label || ""} ${k === "pdf" ? "PDF" : "Excel"}`}
      className={`btn btn-ghost !py-1.5 text-sm ${compact ? "!px-2" : ""} ${k === "pdf" ? "text-red-700 hover:border-red-300 hover:bg-red-50" : "text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50"}`}
    >
      {busy === k ? spin : k === "pdf" ? <PdfIcon size={18} /> : <XlsIcon size={18} />}
      {!compact && <span>{label ? `${label} ` : ""}{k === "pdf" ? "PDF" : "Excel"}</span>}
    </button>
  );
  return (
    <div ref={box} className="relative flex gap-1.5">
      {btn("xlsx")}
      {btn("pdf")}
      {typeof document !== "undefined" &&
        createPortal(
      <AnimatePresence>
        {menu && choices && (
          <motion.div
            ref={pop}
            style={pos}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="fixed z-[80] w-60 overflow-hidden rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-amber-200"
          >
            <div className="flex items-center gap-1.5 px-2.5 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-900/50">
              {menu === "pdf" ? <PdfIcon size={14} /> : <XlsIcon size={14} />} {menu === "pdf" ? "PDF" : "Excel"}
            </div>
            {choices.map((c) => (
              <button key={c.value} type="button" onClick={() => run(menu, c.value)} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-amber-50 active:bg-amber-100">
                <span className="block text-sm font-semibold text-maroon-900">{c.label}</span>
                {c.hint && <span className="block text-[11px] text-amber-900/55">{c.hint}</span>}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
