"use client";

import { ChevronDown } from "lucide-react";
import { useApp } from "@/components/Providers";

/** "Showing 40 of 47 · Show 7 more · Show all" under a long list. */
export function ShowMore({ shown, total, step, onShow }: { shown: number; total: number; step: number; onShow: (limit: number) => void }) {
  const { t } = useApp();
  if (total <= shown) return null;
  const next = Math.min(step, total - shown);
  return (
    <div className="mt-5 flex flex-col items-center gap-2">
      <p className="text-sm text-amber-900/60">{t("shownOf").replace("{a}", String(shown)).replace("{b}", String(total))}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={() => onShow(shown + step)} className="btn btn-ghost">
          <ChevronDown size={16} /> {t("showMore").replace("{n}", String(next))}
        </button>
        {total - shown > step && (
          <button onClick={() => onShow(total)} className="btn btn-ghost">
            {t("showAll")} ({total})
          </button>
        )}
      </div>
    </div>
  );
}
