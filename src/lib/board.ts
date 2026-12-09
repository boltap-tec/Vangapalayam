// Shared bits for the village questions board (ஊர் கேள்விகள்).

export type Question = {
  id: number;
  author: string;
  author_name: string | null;
  author_kulam: string | null;
  topic: string;
  title: string;
  body: string | null;
  photo_path: string | null;
  private: boolean;
  status: "open" | "answered" | "closed";
  hidden: boolean;
  hidden_reason: string | null;
  reports: number;
  metoo: number;
  reply_count: number;
  last_activity: string;
  created_at: string;
  edited_at: string | null;
};

export type Reply = {
  id: number;
  question_id: number;
  author: string;
  author_name: string | null;
  author_kulam: string | null;
  is_committee: boolean;
  body: string;
  official: boolean;
  hidden: boolean;
  hidden_reason: string | null;
  reports: number;
  created_at: string;
  edited_at: string | null;
};

/** [key, icon, Tamil, English, tile colour] */
export const TOPICS: [string, string, string, string, string][] = [
  ["temple", "🛕", "கோவில் / திருவிழா", "Temple / festival", "bg-amber-100"],
  ["tax", "💰", "வரி / ரசீது", "Tax / receipts", "bg-emerald-100"],
  ["village", "🏘️", "ஊர் பணிகள்", "Village works", "bg-sky-100"],
  ["suggestion", "📢", "ஆலோசனை", "Suggestion", "bg-violet-100"],
  ["help", "⚱️", "இறப்பு / உதவி தேவை", "Death / help needed", "bg-slate-100"],
  ["general", "❓", "பொது", "General", "bg-rose-100"],
];
const T = Object.fromEntries(TOPICS.map((t) => [t[0], t]));
export const topic = (k: string) => T[k] || T.general;

export const STATUS: Record<Question["status"], [string, string, string, string]> = {
  open: ["🟡", "திறந்துள்ளது", "Open", "bg-amber-100 text-amber-800"],
  answered: ["🟢", "பதில் அளிக்கப்பட்டது", "Answered", "bg-emerald-100 text-emerald-800"],
  closed: ["⚪", "முடிந்தது", "Closed", "bg-slate-100 text-slate-600"],
};

/** Writers may fix their own post for this long. */
export const EDIT_MINUTES = 15;
export const canStillEdit = (createdAt: string) => Date.now() - new Date(createdAt).getTime() < EDIT_MINUTES * 60_000;

export const RULES_KEY = "vg-board-rules";

/** "5 min ago", "2 days ago", or a date. */
export function ago(iso: string, lang: "ta" | "en") {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const ta = lang === "ta";
  if (s < 60) return ta ? "இப்போது" : "just now";
  if (s < 3600) return ta ? `${Math.floor(s / 60)} நிமிடம் முன்` : `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return ta ? `${Math.floor(s / 3600)} மணி நேரம் முன்` : `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return ta ? `${Math.floor(s / 86400)} நாள் முன்` : `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Shrink a photo to about 150 KB: longest side 1280 px, JPEG. */
export async function compressPhoto(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.72, 0.6, 0.5]) {
    const b = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), "image/jpeg", q));
    if (b.size <= 200_000 || q === 0.5) return b;
  }
  throw new Error("photo");
}

/** Last time this person opened the board (for the "new replies" count). */
export const seenKey = (uid: string) => `vg-board-seen-${uid}`;
