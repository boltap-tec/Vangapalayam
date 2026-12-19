"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Crop, ImageIcon, Send, Trash2 } from "lucide-react";
import { useApp } from "./Providers";
import { Modal } from "./ui";
import { PhotoAdjust } from "./PhotoAdjust";
import { photoUrl } from "@/lib/supabase";
import { donorPhotoPath, removeDonorPhoto, saveDonorPhoto } from "@/lib/donorPhotos";
import type { Donation } from "@/lib/types";

/** "Take photo" and "From gallery" buttons; the picture is adjusted first, then handed back. */
export function PhotoButtons({ onPick, disabled }: { onPick: (f: File) => void; disabled?: boolean }) {
  const { lang } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = ""; // the same picture can be chosen again
    if (f) setChosen(f);
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      <button type="button" disabled={disabled} onClick={() => camera.current?.click()} className="btn btn-ghost text-sm">
        <Camera size={18} /> {L("படம் எடு", "Take photo")}
      </button>
      <button type="button" disabled={disabled} onClick={() => gallery.current?.click()} className="btn btn-ghost text-sm">
        <ImageIcon size={18} /> {L("கேலரி", "Gallery")}
      </button>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={pick} />
      {chosen && (
        <PhotoAdjust
          file={chosen}
          onCancel={() => setChosen(null)}
          onDone={(f) => {
            setChosen(null);
            onPick(f);
          }}
        />
      )}
    </div>
  );
}

/** Local preview address for a picked file, released when it changes. */
export function useFileUrl(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

/** Add, change, adjust or remove one donor's photo, and go on to their thank-you poster. */
export function DonorPhotoModal({
  donor,
  version,
  onClose,
  onChanged,
  onPoster,
}: {
  donor: Donation | null;
  version?: string;
  onClose: () => void;
  onChanged: () => Promise<unknown>;
  onPoster: (d: Donation) => void;
}) {
  const { lang, t, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<File | null>(null); // the stored photo, opened again to adjust

  async function run(job: () => Promise<void>) {
    setBusy(true);
    try {
      await job();
      await onChanged();
      toast(t("saved"));
    } catch (e) {
      toast((e as Error).message || L("படத்தைச் சேமிக்க முடியவில்லை", "Could not save the photo"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function adjust(id: string) {
    setBusy(true);
    try {
      const res = await fetch(photoUrl(donorPhotoPath(id), version)!, { cache: "reload" });
      if (!res.ok) throw new Error();
      setSaved(new File([await res.blob()], "photo.jpg", { type: "image/jpeg" }));
    } catch {
      toast(L("படத்தைத் திறக்க முடியவில்லை", "Could not open the photo"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!donor} onClose={onClose} title={L("நன்கொடையாளர் படம்", "Donor photo")}>
      {donor && (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className={`flex h-44 w-44 items-center justify-center overflow-hidden rounded-full bg-amber-100 ring-4 ring-gold-400 ${busy ? "animate-pulse" : ""}`}>
              {version ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl(donorPhotoPath(donor.id), version)!} alt={donor.name} className="h-full w-full object-cover" />
              ) : (
                <Camera size={48} className="text-amber-900/30" />
              )}
            </div>
            <div className="font-bold text-maroon-900">{donor.name}</div>
          </div>
          <PhotoButtons disabled={busy} onPick={(f) => run(() => saveDonorPhoto(donor.id, f))} />
          <button disabled={busy} onClick={() => onPoster(donor)} className="btn btn-primary w-full">
            <Send size={18} /> {L("நன்றி படம் அனுப்பு", "Send thank-you image")}
          </button>
          {version && (
            <div className="flex justify-center gap-4">
              <button disabled={busy} onClick={() => adjust(donor.id)} className="flex items-center gap-1.5 p-2 text-sm font-semibold text-maroon-800">
                <Crop size={15} /> {L("சரிசெய்", "Adjust")}
              </button>
              <button
                disabled={busy}
                onClick={() => confirm(L("படத்தை நீக்கவா?", "Remove this photo?")) && run(() => removeDonorPhoto(donor.id))}
                className="flex items-center gap-1.5 p-2 text-sm font-semibold text-red-600"
              >
                <Trash2 size={15} /> {L("நீக்கு", "Remove")}
              </button>
            </div>
          )}
          {saved && (
            <PhotoAdjust
              file={saved}
              onCancel={() => setSaved(null)}
              onDone={(f) => {
                setSaved(null);
                run(() => saveDonorPhoto(donor.id, f));
              }}
            />
          )}
        </div>
      )}
    </Modal>
  );
}
