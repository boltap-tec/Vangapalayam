"use client";

import { useEffect, useMemo, useState } from "react";
import { Share2 } from "lucide-react";
import { useApp } from "./Providers";
import { PdfIcon } from "./ExportButtons";
import { Modal, Segmented } from "./ui";
import { DonorVideo } from "./DonorVideo";
import { shareFiles } from "@/lib/data";
import { rupees, todayISO } from "@/lib/format";
import type { DonorPhotos } from "@/lib/donorPhotos";
import type { Donation } from "@/lib/types";

/** Choose donors, see the poster, then share it as pictures or a PDF. Mount it with a new key each time it opens. */
export function DonorPosterModal({ rows, photos, initial, onClose }: { rows: Donation[]; photos: DonorPhotos; initial: string[]; onClose: () => void }) {
  const { lang, t, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [picked, setPicked] = useState(() => new Set(initial));
  const [showPhotos, setShowPhotos] = useState(true);
  const [showAmounts, setShowAmounts] = useState(true);
  const [pages, setPages] = useState<{ blob: Blob; url: string }[]>([]);
  const [working, setWorking] = useState(true);
  const [sending, setSending] = useState(false);
  const [view, setView] = useState<"image" | "video">("image");

  const chosen = useMemo(() => rows.filter((d) => picked.has(d.id)), [rows, picked]);
  const withPhoto = chosen.filter((d) => photos[d.id]).length;

  // Redraw shortly after the last change; an older drawing never replaces a newer one.
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      if (!chosen.length) return setPages([]);
      setWorking(true);
      try {
        const { makePosters } = await import("@/lib/donorPoster");
        const blobs = await makePosters(chosen, { photos, showPhotos, showAmounts });
        if (!stale) setPages(blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) })));
      } catch (e) {
        if (!stale) {
          setPages([]);
          toast((e as Error).message, "error");
        }
      } finally {
        if (!stale) setWorking(false);
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [chosen, photos, showPhotos, showAmounts, toast]);
  useEffect(() => () => pages.forEach((p) => URL.revokeObjectURL(p.url)), [pages]);

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      setWorking(true);
      return n;
    });
  const change = (f: () => void) => {
    setWorking(true);
    f();
  };

  async function send(kind: "jpg" | "pdf") {
    setSending(true);
    try {
      const base = `nankodai-${todayISO()}`;
      const blobs = pages.map((p) => p.blob);
      let files: File[];
      if (kind === "pdf") {
        const { postersPdf } = await import("@/lib/donorPoster");
        files = [new File([await postersPdf(blobs)], `${base}.pdf`, { type: "application/pdf" })];
      } else files = blobs.map((b, i) => new File([b], `${base}${blobs.length > 1 ? `-${i + 1}` : ""}.jpg`, { type: "image/jpeg" }));
      await shareFiles(files);
    } catch (e) {
      // Closing the share sheet without choosing an app is not an error
      const m = (e as Error).message || "";
      if ((e as Error).name !== "AbortError" && !/cancel/i.test(m)) toast(m, "error");
    } finally {
      setSending(false);
    }
  }

  const ready = pages.length > 0 && chosen.length > 0 && !working && !sending;
  return (
    <Modal open onClose={onClose} title={L("நன்கொடையாளர் போஸ்டர்", "Donor poster")}>
      <div className="space-y-4">
        {chosen.length > 0 && (
          <Segmented value={view} onChange={setView} options={[{ value: "image", label: L("🖼️ படம்", "🖼️ Image") }, { value: "video", label: L("🎬 வீடியோ", "🎬 Video") }]} />
        )}
        {view === "video" && chosen.length > 0 ? (
          <DonorVideo key={`${chosen.map((d) => d.id + photos[d.id]).join()}-${showPhotos}-${showAmounts}`} donors={chosen} photos={photos} showPhotos={showPhotos} showAmounts={showAmounts} />
        ) : (
          <>
        <div className={`flex snap-x gap-3 overflow-x-auto transition-opacity ${working ? "opacity-50" : ""}`} aria-busy={working}>
          {chosen.length === 0 ? (
            <div className="w-full rounded-2xl bg-amber-50 p-8 text-center text-sm text-amber-900/60">{L("கீழே பெயர்களைத் தேர்வு செய்யவும்", "Choose names below")}</div>
          ) : pages.length === 0 ? (
            <div className="h-80 w-full animate-pulse rounded-2xl bg-amber-100" />
          ) : (
            pages.map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.url} src={p.url} alt={`${L("போஸ்டர்", "Poster")} ${i + 1}`} className="mx-auto max-h-[46vh] shrink-0 snap-center rounded-2xl shadow-lg" />
            ))
          )}
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <button disabled={!ready} onClick={() => send("jpg")} className="btn btn-primary">
            <Share2 size={18} /> {L("படத்தைப் பகிர்", "Share image")}
            {pages.length > 1 ? ` (${pages.length})` : ""}
          </button>
          <button disabled={!ready} onClick={() => send("pdf")} className="btn btn-ghost" aria-label="PDF">
            <PdfIcon size={18} /> PDF
          </button>
        </div>
          </>
        )}

        <div className="space-y-1 rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-maroon-900">
          <Check on={showPhotos} set={(v) => change(() => setShowPhotos(v))} label={`${L("படங்களுடன்", "With photos")} (${withPhoto}/${chosen.length})`} />
          <Check on={showAmounts} set={(v) => change(() => setShowAmounts(v))} label={L("தொகையைக் காட்டு", "Show amounts")} />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-sm">
            <b className="text-maroon-900">
              {t("donor")} · {chosen.length}/{rows.length}
            </b>
            <button className="p-2 font-semibold text-saffron-700" onClick={() => change(() => setPicked(new Set(picked.size === rows.length ? [] : rows.map((d) => d.id))))}>
              {picked.size === rows.length ? L("அனைத்தையும் நீக்கு", "Clear all") : L("அனைத்தையும் தேர்வு செய்", "Select all")}
            </button>
          </div>
          <div className="max-h-64 divide-y divide-amber-100 overflow-y-auto rounded-2xl bg-white px-3">
            {rows.map((d) => (
              <Check key={d.id} on={picked.has(d.id)} set={() => toggle(d.id)} label={`${photos[d.id] ? "📷 " : ""}${d.name}`} right={rupees(d.amount)} />
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Check({ on, set, label, right }: { on: boolean; set: (v: boolean) => void; label: string; right?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-5 w-5 shrink-0 accent-emerald-700" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {right && <span className="shrink-0 font-bold text-emerald-700">{right}</span>}
    </label>
  );
}
