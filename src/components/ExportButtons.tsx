"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { FileSpreadsheet, FileText } from "lucide-react";
import { useApp } from "./Providers";
import type { ExportKind } from "@/lib/data";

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
      className={`btn btn-ghost !py-2 text-sm ${compact ? "!px-2.5" : ""} ${k === "pdf" ? "text-red-700" : "text-emerald-700"}`}
    >
      {busy === k ? spin : k === "pdf" ? <FileText size={16} /> : <FileSpreadsheet size={16} />}
      {!compact && <span>{label ? `${label} ` : ""}{k === "pdf" ? "PDF" : "Excel"}</span>}
    </button>
  );
  return <div className="flex gap-1.5">{btn("xlsx")}{btn("pdf")}</div>;
}
