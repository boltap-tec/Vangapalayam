"use client";

import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { useApp } from "./Providers";
import { shareFiles } from "@/lib/data";
import { todayISO } from "@/lib/format";
import type { PosterOptions } from "@/lib/donorPoster";
import type { Donation } from "@/lib/types";

/** Makes the animated greeting for the chosen donor(s), plays it, then shares it. Mount with a new key to make it again. */
export function DonorVideo({ donors, photos, showPhotos, showAmounts }: { donors: Donation[] } & PosterOptions) {
  const { lang, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [progress, setProgress] = useState(0);
  const [video, setVideo] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState<"unsupported" | "error" | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const stop = new AbortController();
    let url = "";
    (async () => {
      // Wait a moment: several names may be ticked one after another
      await new Promise((r) => setTimeout(r, 500));
      if (stop.signal.aborted) return;
      const { makeDonorVideo, VideoUnsupported } = await import("@/lib/donorVideo");
      try {
        const blob = await makeDonorVideo(donors, { photos, showPhotos, showAmounts }, (p) => !stop.signal.aborted && setProgress(p), stop.signal);
        if (stop.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setVideo({ blob, url });
      } catch (e) {
        if (!stop.signal.aborted) setFailed(e instanceof VideoUnsupported ? "unsupported" : "error");
      }
    })().catch(() => !stop.signal.aborted && setFailed("error"));
    return () => {
      stop.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [donors, photos, showPhotos, showAmounts]);

  async function send() {
    if (!video) return;
    setSending(true);
    try {
      await shareFiles([new File([video.blob], `nankodai-${donors.length === 1 ? `${donors[0].receipt_no}-` : ""}${todayISO()}.mp4`, { type: "video/mp4" })]);
    } catch (e) {
      // Closing the share sheet without choosing an app is not an error
      const m = (e as Error).message || "";
      if ((e as Error).name !== "AbortError" && !/cancel/i.test(m)) toast(m, "error");
    } finally {
      setSending(false);
    }
  }

  if (failed)
    return (
      <div className="rounded-2xl bg-amber-50 p-8 text-center text-sm font-semibold text-amber-900/70">
        {failed === "unsupported"
          ? L("இந்த கைபேசியில் வீடியோ உருவாக்க முடியாது. படத்தை அனுப்பவும்.", "This phone can't make the video. Please send the image instead.")
          : L("வீடியோ உருவாக்க முடியவில்லை. படத்தை அனுப்பவும்.", "The video could not be made. Please send the image instead.")}
      </div>
    );

  const pct = Math.round(progress * 100);
  return (
    <div className="space-y-4">
      {video ? (
        <video src={video.url} autoPlay loop muted playsInline controls className="mx-auto max-h-[46vh] rounded-2xl shadow-lg" />
      ) : (
        <div className="flex h-[46vh] flex-col items-center justify-center gap-4 rounded-2xl bg-amber-50 px-8 text-center" role="status">
          <span className="animate-bounce text-5xl">🪔</span>
          <div className="text-sm font-semibold text-maroon-900">{L("வீடியோ உருவாகிறது…", "Making the video…")} {pct}%</div>
          <div className="h-2.5 w-full max-w-56 overflow-hidden rounded-full bg-amber-200">
            <div className="h-full rounded-full bg-emerald-600 transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <div className="text-xs text-amber-900/60">{L("முடியும் வரை இந்தத் திரையிலேயே இருக்கவும்", "Please stay on this screen until it finishes")}</div>
        </div>
      )}
      <button disabled={!video || sending} onClick={send} className="btn btn-primary w-full">
        <Share2 size={18} /> {L("வீடியோவைப் பகிர்", "Share video")}
      </button>
    </div>
  );
}
