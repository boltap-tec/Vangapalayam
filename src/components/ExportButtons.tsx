"use client";

import { useState } from "react";
import { motion } from "framer-motion";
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
export function ExportButtons({
  onExport,
  label,
  compact,
}: {
  onExport: (kind: ExportKind) => Promise<unknown> | unknown;
  label?: string;
  compact?: boolean;
}) {
  const { toast } = useApp();
  const [busy, setBusy] = useState<ExportKind | null>(null);
  async function run(k: ExportKind) {
    if (busy) return;
    setBusy(k);
    try {
      await onExport(k);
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
      onClick={() => run(k)}
      disabled={!!busy}
      aria-label={`${label || ""} ${k === "pdf" ? "PDF" : "Excel"}`}
      className={`btn btn-ghost !py-1.5 text-sm ${compact ? "!px-2" : ""} ${k === "pdf" ? "text-red-700 hover:border-red-300 hover:bg-red-50" : "text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50"}`}
    >
      {busy === k ? spin : k === "pdf" ? <PdfIcon size={18} /> : <XlsIcon size={18} />}
      {!compact && <span>{label ? `${label} ` : ""}{k === "pdf" ? "PDF" : "Excel"}</span>}
    </button>
  );
  return <div className="flex gap-1.5">{btn("xlsx")}{btn("pdf")}</div>;
}
