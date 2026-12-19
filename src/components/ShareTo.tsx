"use client";

import { useEffect, useState } from "react";
import { Check, MessageCircle, Send, Share2 } from "lucide-react";
import { useApp } from "./Providers";
import { normalizePhone } from "@/lib/auth-utils";
import { canShareFiles, donationMessage, loadMsgTemplates, openExternal, shareFiles, whatsappUrl } from "@/lib/data";
import { splitDonorName } from "@/lib/format";
import type { Donation } from "@/lib/types";

/**
 * Send the image or video to the donor's own WhatsApp number (or any number typed in), or to
 * anyone through the phone's share list. WhatsApp lets no app or website attach a file to a
 * chosen number, so that way has two steps: the message opens the chat, which puts it at the
 * top of WhatsApp's recent chats, and then the file is shared there.
 */
export function ShareTo({ donors, kind, files, disabled, showAmounts, children }: { donors: Donation[]; kind: "image" | "video"; files: () => File[]; disabled: boolean; showAmounts: boolean; children?: React.ReactNode }) {
  const { lang, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const donor = donors.length === 1 ? donors[0] : null;
  const own = normalizePhone(donor?.phone);
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(own || "");
  const [messaged, setMessaged] = useState(false);
  const [busy, setBusy] = useState(false);
  const phone = normalizePhone(number);
  const what = kind === "video" ? L("வீடியோ", "video") : L("படம்", "image");

  useEffect(() => {
    if (open) loadMsgTemplates().catch(() => {}); // ready before the tap, so the browser does not block the new tab
  }, [open]);

  function message() {
    // The receipt message has the amount, so it goes only to the donor
    const text =
      donor && phone === own && showAmounts
        ? donationMessage(donor)
        : donor
          ? `🙏 ${splitDonorName(donor.name)[0]} அவர்களின் நன்கொடைக்கு மனமார்ந்த நன்றி!\n- வாங்கப்பாளையம் திருக்கோவில்`
          : "🙏 நன்கொடையாளர்கள் அனைவருக்கும் மனமார்ந்த நன்றி!\n- வாங்கப்பாளையம் திருக்கோவில்";
    openExternal(whatsappUrl(phone, text));
    setMessaged(true);
  }

  async function share() {
    setBusy(true);
    try {
      const list = files();
      const sheet = canShareFiles(list);
      await shareFiles(list);
      if (!sheet) toast(L("சேமிக்கப்பட்டது. WhatsApp-இல் 📎 மூலம் இணைக்கவும்", "Saved. Attach it in WhatsApp with 📎"));
    } catch (e) {
      // Closing the share list without choosing an app is not an error
      const m = (e as Error).message || "";
      if ((e as Error).name !== "AbortError" && !/cancel/i.test(m)) toast(m, "error");
    } finally {
      setBusy(false);
    }
  }

  const step = "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-maroon-900 shadow";
  return (
    <div className="space-y-3">
      <button type="button" disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)} className="btn w-full !bg-emerald-600 text-sm !text-white disabled:opacity-50">
        <MessageCircle size={18} /> {own ? L("நன்கொடையாளருக்கு அனுப்பு", "Send to donor's number") : L("எண்ணுக்கு அனுப்பு", "Send to a WhatsApp number")}
      </button>
      {open && (
        <div className="space-y-3 rounded-2xl bg-emerald-50 p-3">
          <div>
            <label className="label" htmlFor="share-number">{L("WhatsApp எண் (மாற்றலாம்)", "WhatsApp number (you can change it)")}</label>
            <input
              id="share-number"
              className="input"
              type="tel"
              inputMode="numeric"
              placeholder="98765 43210"
              value={number}
              onChange={(e) => {
                setNumber(e.target.value);
                setMessaged(false);
              }}
            />
            {number.trim() !== "" && !phone && <p className="mt-1 text-xs font-semibold text-red-600">{L("10 இலக்க கைபேசி எண்ணை உள்ளிடவும்", "Enter a 10-digit mobile number")}</p>}
          </div>
          <div className="flex items-center gap-3">
            <span className={step}>{messaged ? <Check size={16} className="text-emerald-600" /> : 1}</span>
            <button type="button" disabled={!phone} onClick={message} className={`btn flex-1 text-sm ${messaged ? "btn-ghost" : "btn-primary"}`}>
              <Send size={16} /> {L("நன்றிச் செய்தி அனுப்பு", "Send thank-you message")}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className={step}>2</span>
            <button type="button" disabled={!phone || disabled || busy} onClick={share} className={`btn flex-1 text-sm ${messaged ? "btn-primary" : "btn-ghost"}`}>
              <Share2 size={16} /> {L(`${what} அனுப்பு`, `Send ${what}`)}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-maroon-900/75">
            {L(
              "முதலில் செய்தியை அனுப்பிவிட்டு இங்கே திரும்பவும். பிறகு 2-ஐத் தொட்டு WhatsApp-ஐத் தேர்வு செய்தால், இந்த எண் மேலே இருக்கும்.",
              "Send the message first, then come back here. Tap 2 and choose WhatsApp: this number will be at the top."
            )}
          </p>
        </div>
      )}
      <div className={children ? "grid grid-cols-[1fr_auto] gap-3" : ""}>
        <button type="button" disabled={disabled || busy} onClick={share} className="btn btn-primary w-full text-sm">
          <Share2 size={18} /> {L("பிறருக்குப் பகிர்", "Share with others")}
        </button>
        {children}
      </div>
    </div>
  );
}
