/**
 * Tamil panchangam (பஞ்சாங்கம்) worked out in the app from the positions of the
 * sun and moon. Nothing is fetched from outside.
 *
 * - Positions come from astronomy-engine (MIT); sidereal = tropical − Lahiri ayanamsa.
 * - Days run sunrise to sunrise at the village (LOCATION below), times are shown in IST.
 * - Tamil month day 1 = the day the sun enters the sign, if before sunset; else the next day.
 * - Rahu / Yamagandam / Kuligai use the fixed times printed on Tamil daily sheets (6 am–6 pm split in 8).
 *
 * It can be a day off from a printed calendar when a tithi/star changes very close to
 * sunrise, so the page says to check with the temple's பஞ்சாங்கம் for important events.
 */
import { Body, EclipticGeoMoon, Observer, SearchRiseSet, SunPosition } from "astronomy-engine";

/** Vangapalayam, Karur, Tamil Nadu (confirmed by the user 2026-12-12). */
export const LOCATION = { lat: 10.97, lon: 78.06, name: "Vangapalayam, Karur" };
const observer = new Observer(LOCATION.lat, LOCATION.lon, 120);

const IST = 330 * 60_000; // +5:30 in ms
const DAY = 86_400_000;

// ---------- names: [Tamil, English] ----------
export const TAMIL_MONTHS: [string, string][] = [
  ["சித்திரை", "Chithirai"], ["வைகாசி", "Vaikasi"], ["ஆனி", "Aani"], ["ஆடி", "Aadi"],
  ["ஆவணி", "Avani"], ["புரட்டாசி", "Purattasi"], ["ஐப்பசி", "Aippasi"], ["கார்த்திகை", "Karthigai"],
  ["மார்கழி", "Margazhi"], ["தை", "Thai"], ["மாசி", "Maasi"], ["பங்குனி", "Panguni"],
];
export const WEEKDAYS: [string, string][] = [
  ["ஞாயிறு", "Sunday"], ["திங்கள்", "Monday"], ["செவ்வாய்", "Tuesday"], ["புதன்", "Wednesday"],
  ["வியாழன்", "Thursday"], ["வெள்ளி", "Friday"], ["சனி", "Saturday"],
];
const TITHI: [string, string][] = [
  ["பிரதமை", "Prathamai"], ["துவிதியை", "Dvitiyai"], ["திருதியை", "Tritiyai"], ["சதுர்த்தி", "Chaturthi"],
  ["பஞ்சமி", "Panchami"], ["சஷ்டி", "Sashti"], ["சப்தமி", "Saptami"], ["அஷ்டமி", "Ashtami"],
  ["நவமி", "Navami"], ["தசமி", "Dasami"], ["ஏகாதசி", "Ekadasi"], ["துவாதசி", "Dvadasi"],
  ["திரயோதசி", "Trayodasi"], ["சதுர்த்தசி", "Chaturdasi"],
];
export const NAKSHATRA: [string, string][] = [
  ["அசுவினி", "Ashwini"], ["பரணி", "Bharani"], ["கார்த்திகை", "Krittikai"], ["ரோகிணி", "Rohini"],
  ["மிருகசீரிடம்", "Mirugasirisham"], ["திருவாதிரை", "Thiruvathirai"], ["புனர்பூசம்", "Punarpoosam"],
  ["பூசம்", "Poosam"], ["ஆயில்யம்", "Ayilyam"], ["மகம்", "Magam"], ["பூரம்", "Pooram"],
  ["உத்திரம்", "Uthiram"], ["அஸ்தம்", "Hastham"], ["சித்திரை", "Chithirai"], ["சுவாதி", "Swathi"],
  ["விசாகம்", "Visakam"], ["அனுஷம்", "Anusham"], ["கேட்டை", "Kettai"], ["மூலம்", "Moolam"],
  ["பூராடம்", "Pooradam"], ["உத்திராடம்", "Uthiradam"], ["திருவோணம்", "Thiruvonam"], ["அவிட்டம்", "Avittam"],
  ["சதயம்", "Sathayam"], ["பூரட்டாதி", "Poorattathi"], ["உத்திரட்டாதி", "Uthirattathi"], ["ரேவதி", "Revathi"],
];
const YOGA: [string, string][] = [
  ["விஷ்கம்பம்", "Vishkambha"], ["ப்ரீதி", "Priti"], ["ஆயுஷ்மான்", "Ayushman"], ["சௌபாக்கியம்", "Saubhagya"],
  ["சோபனம்", "Shobhana"], ["அதிகண்டம்", "Atiganda"], ["சுகர்மம்", "Sukarma"], ["திருதி", "Dhriti"],
  ["சூலம்", "Shula"], ["கண்டம்", "Ganda"], ["விருத்தி", "Vriddhi"], ["துருவம்", "Dhruva"],
  ["வியாகாதம்", "Vyaghata"], ["ஹர்ஷணம்", "Harshana"], ["வஜ்ரம்", "Vajra"], ["சித்தி", "Siddhi"],
  ["வியதீபாதம்", "Vyatipata"], ["வரீயான்", "Variyan"], ["பரிகம்", "Parigha"], ["சிவம்", "Shiva"],
  ["சித்தம்", "Siddha"], ["சாத்தியம்", "Sadhya"], ["சுபம்", "Shubha"], ["சுப்பிரம்", "Shukla"],
  ["பிராம்யம்", "Brahma"], ["ஐந்திரம்", "Indra"], ["வைதிருதி", "Vaidhriti"],
];
const KARANA_MOVING: [string, string][] = [
  ["பவம்", "Bava"], ["பாலவம்", "Balava"], ["கௌலவம்", "Kaulava"], ["தைதுலம்", "Taitila"],
  ["கரசை", "Garaja"], ["வணிசை", "Vanija"], ["பத்திரை", "Vishti"],
];
export const RASI: [string, string][] = [
  ["மேஷம்", "Mesham"], ["ரிஷபம்", "Rishabam"], ["மிதுனம்", "Mithunam"], ["கடகம்", "Kadagam"],
  ["சிம்மம்", "Simmam"], ["கன்னி", "Kanni"], ["துலாம்", "Thulam"], ["விருச்சிகம்", "Viruchigam"],
  ["தனுசு", "Dhanusu"], ["மகரம்", "Magaram"], ["கும்பம்", "Kumbam"], ["மீனம்", "Meenam"],
];
const YEARS = (
  "பிரபவ விபவ சுக்ல பிரமோதூத பிரசோற்பத்தி ஆங்கீரச ஸ்ரீமுக பவ யுவ தாது ஈஸ்வர வெகுதானிய பிரமாதி விக்கிரம விஷு " +
  "சித்திரபானு சுபானு தாரண பார்த்திப விய சர்வசித்து சர்வதாரி விரோதி விக்ருதி கர நந்தன விஜய ஜய மன்மத துன்முகி " +
  "ஹேவிளம்பி விளம்பி விகாரி சார்வரி பிலவ சுபகிருது சோபகிருது குரோதி விசுவாசுவ பராபவ பிலவங்க கீலக சௌமிய சாதாரண " +
  "விரோதிகிருது பரிதாபி பிரமாதீச ஆனந்த ராட்சச நள பிங்கள காளயுக்தி சித்தார்த்தி ரௌத்திரி துன்மதி துந்துபி ருத்ரோத்காரி ரக்தாட்சி குரோதன அட்சய"
).split(" ");
const YEARS_EN = (
  "Prabhava Vibhava Shukla Pramodoota Prajothpatti Angirasa Srimukha Bhava Yuva Dhatu Eeswara Bahudhanya Pramathi Vikrama Vishu " +
  "Chitrabhanu Subhanu Tarana Parthiba Vyaya Sarvajith Sarvadhari Virodhi Vikruthi Kara Nandana Vijaya Jaya Manmatha Durmukhi " +
  "Hevilambi Vilambi Vikari Sarvari Plava Subhakrith Sobhakrith Krodhi Visvavasu Parabhava Plavanga Keelaka Saumya Sadharana " +
  "Virodhikrith Paridhabi Pramadhisa Ananda Rakshasa Nala Pingala Kalayukthi Siddharthi Raudhri Durmathi Dundubhi Rudhirodgari Raktakshi Krodhana Akshaya"
).split(" ");

/** Vaara soolam: direction to avoid travelling, and its remedy, by weekday. */
const SOOLAM: [string, string, string, string][] = [
  ["மேற்கு", "West", "வெல்லம்", "Jaggery"],
  ["கிழக்கு", "East", "தயிர்", "Curd"],
  ["வடக்கு", "North", "பால்", "Milk"],
  ["வடக்கு", "North", "பால்", "Milk"],
  ["தெற்கு", "South", "தைலம்", "Oil"],
  ["மேற்கு", "West", "வெல்லம்", "Jaggery"],
  ["கிழக்கு", "East", "தைலம்", "Oil"],
];
/** 1-based 1½-hour slot from 6 am (Sun..Sat). */
const RAHU = [8, 2, 7, 5, 6, 4, 3];
const YAMA = [5, 4, 3, 2, 1, 7, 6];
const KULIGAI = [7, 6, 5, 4, 3, 2, 1];

// ---------- astronomy ----------
const norm = (a: number) => ((a % 360) + 360) % 360;
/** Lahiri (Chitrapaksha) ayanamsa, degrees. */
function ayanamsa(t: Date) {
  const years = (t.getTime() - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY);
  return 23.857 + years * (50.28 / 3600);
}
const sunLon = (t: Date) => norm(SunPosition(t).elon - ayanamsa(t));
const moonLon = (t: Date) => norm(EclipticGeoMoon(t).lon - ayanamsa(t));
/** Moon minus sun: 0..360 (12° per tithi). */
const elong = (t: Date) => norm(EclipticGeoMoon(t).lon - SunPosition(t).elon);

/**
 * First time after `from` when `f` (an angle that only grows, wrapping at 360)
 * reaches `target`. `rate` is degrees per day, used for the first guess.
 */
function crossing(f: (t: Date) => number, target: number, from: Date, rate: number): Date {
  const gap = norm(target - f(from));
  let lo = from.getTime();
  let hi = lo + (gap / rate) * DAY * 1.4 + DAY / 12;
  // make sure hi is past the crossing
  while (norm(f(new Date(hi)) - f(from)) < gap && hi - lo < 40 * DAY) hi += DAY / 4;
  for (let i = 0; i < 40 && hi - lo > 30_000; i++) {
    const mid = (lo + hi) / 2;
    if (norm(f(new Date(mid)) - f(from)) < gap) lo = mid;
    else hi = mid;
  }
  return new Date(hi);
}

// ---------- day helpers (dates are "YYYY-MM-DD" in IST) ----------
const istMidnight = (iso: string) => new Date(Date.parse(iso + "T00:00:00Z") - IST);
export const isoAddDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const isoToday = () => new Date(Date.now() + IST).toISOString().slice(0, 10);
const atIST = (iso: string, h: number, m = 0) => new Date(istMidnight(iso).getTime() + (h * 60 + m) * 60_000);

const riseCache = new Map<string, { rise: Date; set: Date }>();
function sunTimes(iso: string) {
  let v = riseCache.get(iso);
  if (!v) {
    const start = istMidnight(iso);
    const rise = SearchRiseSet(Body.Sun, observer, +1, start, 1)?.date ?? atIST(iso, 6);
    const set = SearchRiseSet(Body.Sun, observer, -1, start, 1)?.date ?? atIST(iso, 18);
    v = { rise, set };
    riseCache.set(iso, v);
  }
  return v;
}

const tithiAt = (t: Date) => Math.floor(elong(t) / 12); // 0..29
const nakAt = (t: Date) => Math.floor(moonLon(t) / (360 / 27)); // 0..26
const yogaAt = (t: Date) => Math.floor(norm(sunLon(t) + moonLon(t)) / (360 / 27));
const karanaAt = (t: Date) => Math.floor(elong(t) / 6); // 0..59

/** Amanta lunar month (0 = Chaitra) for a time: from the sun's sign at the new moon that began it. */
function lunarMonth(t: Date) {
  const e = elong(t);
  const nm = crossing(elong, 0, new Date(t.getTime() - ((e + 14) / 12.2) * DAY), 12.2);
  const start = nm.getTime() > t.getTime() ? crossing(elong, 0, new Date(nm.getTime() - 32 * DAY), 12.2) : nm;
  return (Math.floor(sunLon(start) / 30) + 1) % 12;
}

export interface Span<T> { value: T; end: Date }

export type FlagKey =
  | "amavasai" | "pournami" | "ekadasi" | "pradosham" | "sashti" | "sankatahara"
  | "chaturthi" | "karthigai" | "thiruvonam" | "shivaratri" | "ashtami" | "navami"
  | "muhurtham" | "karinaal";

export const FLAGS: Record<FlagKey, { icon: string; ta: string; en: string; tone: string; avoid?: boolean }> = {
  muhurtham: { icon: "💍", ta: "சுப முகூர்த்தம்", en: "Subha muhurtham", tone: "bg-pink-100 text-pink-900" },
  karinaal: { icon: "⚫", ta: "கரிநாள்", en: "Karinaal", tone: "bg-neutral-800 text-white", avoid: true },
  amavasai: { icon: "🌑", ta: "அமாவாசை", en: "Amavasai", tone: "bg-slate-700 text-white" },
  pournami: { icon: "🌕", ta: "பௌர்ணமி", en: "Pournami", tone: "bg-yellow-300 text-amber-950" },
  ekadasi: { icon: "🪷", ta: "ஏகாதசி", en: "Ekadasi", tone: "bg-sky-100 text-sky-900" },
  pradosham: { icon: "🔱", ta: "பிரதோஷம்", en: "Pradosham", tone: "bg-indigo-100 text-indigo-900" },
  sashti: { icon: "🦚", ta: "சஷ்டி", en: "Sashti", tone: "bg-emerald-100 text-emerald-900" },
  sankatahara: { icon: "🐘", ta: "சங்கடஹர சதுர்த்தி", en: "Sankatahara Chaturthi", tone: "bg-orange-100 text-orange-900" },
  chaturthi: { icon: "🐘", ta: "சதுர்த்தி", en: "Chaturthi", tone: "bg-orange-100 text-orange-900" },
  karthigai: { icon: "🪔", ta: "கிருத்திகை", en: "Kiruthigai", tone: "bg-red-100 text-red-900" },
  thiruvonam: { icon: "🌀", ta: "திருவோணம்", en: "Thiruvonam", tone: "bg-blue-100 text-blue-900" },
  shivaratri: { icon: "🕉️", ta: "மாத சிவராத்திரி", en: "Masa Shivaratri", tone: "bg-violet-100 text-violet-900" },
  ashtami: { icon: "⚠️", ta: "அஷ்டமி", en: "Ashtami", tone: "bg-stone-200 text-stone-800", avoid: true },
  navami: { icon: "⚠️", ta: "நவமி", en: "Navami", tone: "bg-stone-200 text-stone-800", avoid: true },
};

export type FestivalKind = "tamil" | "hindu" | "national" | "other";
export interface Festival {
  ta: string;
  en: string;
  icon: string;
  /** Tamil Nadu government holiday: the date is shown in red. */
  holiday?: boolean;
  kind: FestivalKind;
  /** Shorter name for the small month-grid box. */
  short?: [string, string];
}

/**
 * Karinaal (கரிநாள்) as printed in Tamil calendars (Om Tamil Calendar, 2026 & 2027),
 * keyed "MM-DD". Other years use the usual Tamil-date list below with the app's
 * Tamil dates, so they can be a day off.
 */
const KARINAAL_PUBLISHED: Record<number, string[]> = {
  2026: "01-15 01-16 01-17 01-25 01-31 02-27 02-28 03-01 03-20 03-29 04-02 04-19 04-28 05-21 05-30 05-31 06-15 07-18 07-26 08-05 08-19 08-26 09-14 10-03 10-16 10-23 11-06 11-17 11-23 11-26 12-03 12-21 12-24 12-26".split(" "),
  2027: "01-15 01-16 01-17 01-25 01-31 02-27 02-28 03-01 03-20 03-29 04-02 04-19 04-28 05-21 05-30 05-31 06-14 06-16 06-21 07-18 07-26 08-05 08-19 08-26 09-14 10-03 10-16 10-23 11-06 11-17 11-22 11-26 12-03 12-22 12-25 12-27".split(" "),
};
/** Fixed Tamil dates per Tamil month (Chithirai = 0), for years without a published list. */
const KARINAAL_RULE: number[][] = [
  [6, 15], [7, 16, 17], [1, 6], [2, 10, 20], [2, 9, 28], [16, 29],
  [6, 20], [1, 7, 10, 17], [6, 9, 11], [1, 2, 3, 11, 17], [15, 16, 17], [6, 15, 19],
];

/**
 * Valarpirai subha muhurtham days as printed in Tamil calendars (Om Tamil Calendar
 * list for 2026–2027). Not something the app can work out.
 */
const MUHURTHAM: Record<string, number[]> = {
  "2026-01": [28], "2026-02": [6, 8, 13, 15, 16, 20], "2026-03": [5, 6, 8, 15, 16, 25],
  "2026-04": [6, 12, 13, 16, 20, 23, 30], "2026-05": [8, 13, 14, 18, 28, 29], "2026-06": [4, 7, 17, 18, 24, 25],
  "2026-07": [2, 5, 12], "2026-08": [23, 30, 31], "2026-09": [7, 13, 17], "2026-10": [25, 30],
  "2026-11": [1, 11, 13, 15, 16, 20, 29], "2026-12": [4, 6, 10, 13, 14],
  "2027-01": [20, 28], "2027-02": [1, 5, 8, 10, 11, 18, 25, 26], "2027-03": [4, 10, 11, 17, 18, 24, 25],
  "2027-04": [1, 4, 11, 12, 18, 23, 26], "2027-05": [3, 9, 12, 16, 17, 19, 23, 26, 27], "2027-06": [7, 10, 13, 17, 24, 25],
  "2027-07": [5, 9, 14], "2027-08": [20, 29], "2027-09": [3, 5, 12, 13, 17], "2027-10": [20, 22, 27, 28],
  "2027-11": [1, 5, 10, 11, 18, 25], "2027-12": [2, 8, 9, 16],
};
/** Years with a published muhurtham / karinaal list built in. */
export const PUBLISHED_YEARS = [2026, 2027];

/** The super admin's additions / removals (settings key "special_days"). */
export type DayEdits = { add: string[]; remove: string[] };
export type SpecialDayEdits = { muhurtham: DayEdits; karinaal: DayEdits };
let edits: SpecialDayEdits = { muhurtham: { add: [], remove: [] }, karinaal: { add: [], remove: [] } };
export function setSpecialDayEdits(e: Partial<SpecialDayEdits>) {
  const fix = (x?: DayEdits): DayEdits => ({ add: x?.add || [], remove: x?.remove || [] });
  edits = { muhurtham: fix(e.muhurtham), karinaal: fix(e.karinaal) };
  dayCache.clear();
}
export const getSpecialDayEdits = () => edits;

export function isMuhurtham(iso: string) {
  if (edits.muhurtham.remove.includes(iso)) return false;
  if (edits.muhurtham.add.includes(iso)) return true;
  return (MUHURTHAM[iso.slice(0, 7)] || []).includes(Number(iso.slice(8)));
}
export function isKarinaal(iso: string) {
  if (edits.karinaal.remove.includes(iso)) return false;
  if (edits.karinaal.add.includes(iso)) return true;
  const list = KARINAAL_PUBLISHED[Number(iso.slice(0, 4))];
  if (list) return list.includes(iso.slice(5));
  const td = tamilDate(iso);
  return KARINAAL_RULE[td.month].includes(td.day);
}

export interface DayInfo {
  iso: string;
  weekday: number;
  sunrise: Date;
  sunset: Date;
  tamil: { year: string; yearEn: string; month: number; day: number };
  tithi: Span<{ idx: number; ta: string; en: string; waxing: boolean }>[];
  nakshatra: Span<number>[];
  yoga: Span<number>[];
  karana: Span<number>[];
  moonRasi: number;
  /** Moon's sign from sunrise to next sunrise, with the time each ends. */
  moonSigns: Span<number>[];
  /** Rasi whose people have chandrashtamam today (moon in their 8th). */
  chandrashtamam: number;
  rahu: [Date, Date];
  yama: [Date, Date];
  kuligai: [Date, Date];
  soolam: { ta: string; en: string; remedyTa: string; remedyEn: string };
  flags: FlagKey[];
  festivals: Festival[];
}

export function tithiName(idx: number) {
  const waxing = idx < 15;
  if (idx === 14) return { idx, waxing, ta: "பௌர்ணமி", en: "Pournami" };
  if (idx === 29) return { idx, waxing, ta: "அமாவாசை", en: "Amavasai" };
  const n = TITHI[idx % 15];
  return { idx, waxing, ta: n[0], en: n[1] };
}
export function karanaName(k: number): [string, string] {
  if (k === 0) return ["கிம்ஸ்துக்னம்", "Kimstughna"];
  if (k === 57) return ["சகுனி", "Shakuni"];
  if (k === 58) return ["சதுஷ்பாதம்", "Chatushpada"];
  if (k === 59) return ["நாகவம்", "Naga"];
  return KARANA_MOVING[(k - 1) % 7];
}
export const yogaName = (i: number) => YOGA[i];

/** Every value of `at` from sunrise until the next sunrise, each with its end time. */
function spans(at: (t: Date) => number, f: (t: Date) => number, unit: number, rate: number, from: Date, to: Date) {
  const out: Span<number>[] = [];
  let t = from;
  for (let i = 0; i < 4; i++) {
    const v = at(t);
    const end = crossing(f, norm((v + 1) * unit), t, rate);
    out.push({ value: v, end });
    if (end.getTime() >= to.getTime()) break;
    t = new Date(end.getTime() + 60_000);
  }
  return out;
}

/** Tamil solar date for a civil day. */
const tamilCache = new Map<string, { month: number; day: number }>();
export function tamilDate(iso: string) {
  const hit = tamilCache.get(iso);
  if (hit) return hit;
  const { set } = sunTimes(iso);
  const month = Math.floor(sunLon(set) / 30);
  // when did the sun enter this sign?
  const back = new Date(set.getTime() - ((sunLon(set) - month * 30) / 0.95 + 1) * DAY);
  const entry = crossing(sunLon, month * 30, back, 0.95);
  let startIso = new Date(entry.getTime() + IST).toISOString().slice(0, 10);
  if (entry.getTime() > sunTimes(startIso).set.getTime()) startIso = isoAddDays(startIso, 1);
  const day = Math.round((Date.parse(iso) - Date.parse(startIso)) / DAY) + 1;
  const v = { month, day };
  tamilCache.set(iso, v);
  return v;
}

const dayCache = new Map<string, DayInfo>();

export function getDay(iso: string): DayInfo {
  const hit = dayCache.get(iso);
  if (hit) return hit;
  const { rise, set } = sunTimes(iso);
  const next = sunTimes(isoAddDays(iso, 1)).rise;
  const weekday = new Date(iso + "T00:00:00Z").getUTCDay();
  const td = tamilDate(iso);
  const [y, m] = iso.split("-").map(Number);
  const yi = (((y - 1987 - (td.month >= 8 && m <= 4 ? 1 : 0)) % 60) + 60) % 60;

  const tithiSpans = spans(tithiAt, elong, 12, 12.2, rise, next);
  const slot = (n: number): [Date, Date] => [atIST(iso, 6, (n - 1) * 90), atIST(iso, 6, n * 90)];

  // --- day markers ---
  // when one tithi covers two sunrises, calendars mark only the first day
  const sr0 = tithiSpans[0].value;
  const sr = tithiAt(sunTimes(isoAddDays(iso, -1)).rise) === sr0 ? -1 : sr0;
  // a tithi that starts and ends inside this day (kshaya) would otherwise be lost
  const nextRiseTithi = tithiAt(next);
  const dayTithis = new Set(tithiSpans.filter((s, i) => (i === 0 && sr !== -1) || (i > 0 && s.end.getTime() < next.getTime() && s.value !== nextRiseTithi)).map((s) => s.value));
  const ss = tithiAt(set);
  const flags: FlagKey[] = [];
  if (isMuhurtham(iso)) flags.push("muhurtham");
  if (isKarinaal(iso)) flags.push("karinaal");
  if (dayTithis.has(29)) flags.push("amavasai");
  if (dayTithis.has(14)) flags.push("pournami");
  if (sr === 10 || sr === 25) flags.push("ekadasi");
  if (ss === 12 || ss === 27) flags.push("pradosham");
  if (sr === 5) flags.push("sashti");
  if (tithiAt(atIST(iso, 21)) === 18) flags.push("sankatahara");
  if (tithiAt(atIST(iso, 12)) === 3) flags.push("chaturthi");
  const nakRise = nakAt(rise);
  if (nakRise === 2) flags.push("karthigai");
  if (nakRise === 21) flags.push("thiruvonam");
  if (tithiAt(atIST(iso, 24)) === 28) flags.push("shivaratri");
  if (sr === 7 || sr === 22) flags.push("ashtami");
  if (sr === 8 || sr === 23) flags.push("navami");

  const moonRasi = Math.floor(moonLon(rise) / 30);
  const s = SOOLAM[weekday];
  const info: DayInfo = {
    iso,
    weekday,
    sunrise: rise,
    sunset: set,
    tamil: { year: YEARS[yi], yearEn: YEARS_EN[yi], month: td.month, day: td.day },
    tithi: tithiSpans.map((x) => ({ value: tithiName(x.value), end: x.end })),
    nakshatra: spans(nakAt, moonLon, 360 / 27, 13.2, rise, next),
    yoga: spans(yogaAt, (t) => norm(sunLon(t) + moonLon(t)), 360 / 27, 14.2, rise, next),
    karana: spans(karanaAt, elong, 6, 12.2, rise, next),
    moonRasi,
    moonSigns: spans((t) => Math.floor(moonLon(t) / 30), moonLon, 30, 13.2, rise, next),
    chandrashtamam: (moonRasi + 5) % 12,
    rahu: slot(RAHU[weekday]),
    yama: slot(YAMA[weekday]),
    kuligai: slot(KULIGAI[weekday]),
    soolam: { ta: s[0], en: s[1], remedyTa: s[2], remedyEn: s[3] },
    flags,
    festivals: festivalsFor(iso, td, { rise, set, sr, nakRise, weekday }),
  };
  dayCache.set(iso, info);
  return info;
}

function festivalsFor(
  iso: string,
  td: { month: number; day: number },
  d: { rise: Date; set: Date; sr: number; nakRise: number; weekday: number }
): Festival[] {
  const out: Festival[] = [];
  const add = (icon: string, ta: string, en: string, kind: FestivalKind, opts: { holiday?: boolean; short?: [string, string] } = {}) =>
    out.push({ icon, ta, en, kind, ...opts });
  const { month, day } = td;
  const nextTd = tamilDate(isoAddDays(iso, 1));
  const noon = atIST(iso, 12);
  const lm = () => lunarMonth(noon);
  // On a new-moon day the ending lunar month is the one that counts; at noon the
  // new moon may already have passed, so read the month at sunrise instead.
  const lmEnding = () => lunarMonth(d.rise);
  /** Star festival of a Tamil month. If the star comes twice in the month, the second one is kept. */
  const starIn = (m: number, star: number) =>
    month === m && d.nakRise === star && !(tamilDate(isoAddDays(iso, 27)).month === m && nakAt(sunTimes(isoAddDays(iso, 27)).rise) === star);
  const md = iso.slice(5);
  const H = { holiday: true };

  // national and other fixed-date days
  if (md === "01-01") add("🎆", "ஆங்கிலப் புத்தாண்டு", "New Year's Day", "other", { ...H, short: ["புத்தாண்டு", "New Year"] });
  if (md === "01-26") add("🇮🇳", "குடியரசு தினம்", "Republic Day", "national", { ...H, short: ["குடியரசு", "Republic"] });
  if (md === "04-14") add("📘", "அம்பேத்கர் ஜெயந்தி", "Ambedkar Jayanti", "national", { ...H, short: ["அம்பேத்கர்", "Ambedkar"] });
  if (md === "05-01") add("🛠️", "தொழிலாளர் தினம்", "May Day", "national", { ...H, short: ["மே தினம்", "May Day"] });
  if (md === "08-15") add("🇮🇳", "சுதந்திர தினம்", "Independence Day", "national", { ...H, short: ["சுதந்திரம்", "Independence"] });
  if (md === "10-02") add("🕊️", "காந்தி ஜெயந்தி", "Gandhi Jayanti", "national", { ...H, short: ["காந்தி", "Gandhi"] });
  if (md === "12-25") add("🎄", "கிறிஸ்துமஸ்", "Christmas", "other", H);
  if (iso === isoAddDays(easter(Number(iso.slice(0, 4))), -2)) add("✝️", "புனித வெள்ளி", "Good Friday", "other", { ...H, short: ["புனித வெள்ளி", "Good Friday"] });

  // solar-calendar days
  if (month === 0 && day === 1) add("🌸", "தமிழ் புத்தாண்டு", "Tamil New Year", "tamil", { ...H, short: ["புத்தாண்டு", "Tamil NY"] });
  if (nextTd.month === 9 && nextTd.day === 1) add("🔥", "போகி", "Bhogi", "tamil");
  if (month === 9 && day === 1) add("🍯", "தைப்பொங்கல்", "Thai Pongal", "tamil", { ...H, short: ["பொங்கல்", "Pongal"] });
  if (month === 9 && day === 2) {
    add("🐄", "மாட்டுப் பொங்கல்", "Mattu Pongal", "tamil", { ...H, short: ["மாட்டுப் பொங்கல்", "Mattu Pongal"] });
    add("📜", "திருவள்ளுவர் தினம்", "Thiruvalluvar Day", "tamil", { short: ["வள்ளுவர்", "Valluvar"] });
  }
  if (month === 9 && day === 3) {
    add("👨‍👩‍👧", "காணும் பொங்கல்", "Kaanum Pongal", "tamil", { ...H, short: ["காணும் பொங்கல்", "Kaanum"] });
    add("🌾", "உழவர் திருநாள்", "Uzhavar Thirunal", "tamil", { short: ["உழவர்", "Uzhavar"] });
  }
  if (month === 3 && day === 18) add("🌊", "ஆடிப்பெருக்கு", "Aadi Perukku", "tamil");
  if (month === 11 && day === 1) add("🙏", "காரடையான் நோன்பு", "Karadaiyan Nombu", "tamil", { short: ["காரடையான்", "Karadaiyan"] });

  // solar month + star / tithi
  if (starIn(9, 7)) add("🦚", "தைப்பூசம்", "Thaipusam", "tamil", H);
  if (starIn(10, 9)) add("🌊", "மாசி மகம்", "Masi Magam", "tamil");
  if (starIn(11, 11)) add("💐", "பங்குனி உத்திரம்", "Panguni Uthiram", "tamil", { short: ["பங்குனி உத்திரம்", "Uthiram"] });
  if (starIn(1, 15)) add("🦚", "வைகாசி விசாகம்", "Vaikasi Visakam", "tamil", { short: ["விசாகம்", "Visakam"] });
  if (starIn(3, 10)) add("🌺", "ஆடிப்பூரம்", "Aadi Pooram", "tamil");
  if (starIn(3, 2) || starIn(9, 2)) add("🦚", month === 3 ? "ஆடிக் கிருத்திகை" : "தைக் கிருத்திகை", month === 3 ? "Aadi Kiruthigai" : "Thai Kiruthigai", "tamil", { short: ["கிருத்திகை", "Kiruthigai"] });
  if (starIn(4, 21)) add("🛶", "ஓணம்", "Onam", "hindu");
  if (month === 7 && nakAtSet(d.set) === 2) add("🪔", "திருக்கார்த்திகை தீபம்", "Karthigai Deepam", "tamil", { short: ["கார்த்திகை தீபம்", "Deepam"] });
  if (month === 8 && d.sr === 10) add("🛕", "வைகுண்ட ஏகாதசி", "Vaikunta Ekadasi", "tamil", { short: ["வைகுண்ட ஏகாதசி", "Vaikunta"] });
  if (starIn(8, 5)) add("💃", "ஆருத்ரா தரிசனம்", "Arudra Darisanam", "tamil", { short: ["ஆருத்ரா", "Arudra"] });
  if (starIn(8, 18)) add("🐒", "அனுமன் ஜெயந்தி", "Hanuman Jayanthi", "hindu", { short: ["அனுமன்", "Hanuman"] });
  if (month === 0 && d.sr === 14) add("🌕", "சித்ரா பௌர்ணமி", "Chithra Pournami", "tamil", { short: ["சித்ரா பௌர்ணமி", "Chithra"] });
  if (month === 3 && d.sr === 29) add("🌑", "ஆடி அமாவாசை", "Aadi Amavasai", "tamil", { short: ["ஆடி அமாவாசை", "Aadi Amavasai"] });
  if (month === 9 && d.sr === 29) add("🌑", "தை அமாவாசை", "Thai Amavasai", "tamil", { short: ["தை அமாவாசை", "Thai Amavasai"] });

  // lunar-month festivals (checked only on the right tithi, so lunarMonth runs rarely)
  const tNoon = tithiAt(noon);
  const tMid = tithiAt(atIST(iso, 24));
  /** The tithi is current at sunrise, or (when it never reaches a sunrise) it runs through noon. */
  const holds = (t: number) => d.sr === t || (d.sr !== t && tNoon === t && tithiAt(sunTimes(isoAddDays(iso, 1)).rise) !== t);
  if (holds(0) && lm() === 0) add("🌿", "யுகாதி", "Ugadi", "hindu");
  if (tNoon === 8 && lm() === 0) add("🏹", "ஸ்ரீ ராம நவமி", "Sri Rama Navami", "hindu", { short: ["ராம நவமி", "Rama Navami"] });
  if (tNoon === 2 && lm() === 1) add("💰", "அட்சய திருதியை", "Akshaya Tritiya", "hindu", { short: ["அட்சய திருதியை", "Akshaya"] });
  if (d.sr === 14 && lm() === 1) add("☸️", "புத்த பூர்ணிமா", "Buddha Purnima", "other", { short: ["புத்த பூர்ணிமா", "Buddha"] });
  if (d.sr === 14 && lm() === 3) add("🙏", "குரு பூர்ணிமா", "Guru Purnima", "hindu", { short: ["குரு பூர்ணிமா", "Guru"] });
  if (d.weekday === 5 && tNoon >= 6 && tNoon <= 13 && lm() === 4) add("🪷", "வரலட்சுமி விரதம்", "Varalakshmi Vratham", "hindu", { short: ["வரலட்சுமி", "Varalakshmi"] });
  if (d.sr === 14 && lm() === 4) add("🧵", "ஆவணி அவிட்டம் / ரக்ஷா பந்தன்", "Avani Avittam / Raksha Bandhan", "hindu", { short: ["ஆவணி அவிட்டம்", "Avittam"] });
  if (d.sr === 22 && lm() === 4) add("🪈", "கிருஷ்ண ஜெயந்தி", "Krishna Jayanthi", "hindu", { ...H, short: ["கிருஷ்ண ஜெயந்தி", "Krishna"] });
  if (tNoon === 3 && lm() === 5) add("🐘", "விநாயகர் சதுர்த்தி", "Vinayagar Chaturthi", "hindu", { ...H, short: ["விநாயகர் சதுர்த்தி", "Vinayagar"] });
  if (d.sr === 29 && lmEnding() === 5) add("🌑", "மகாளய அமாவாசை", "Mahalaya Amavasai", "hindu", { short: ["மகாளய அமாவாசை", "Mahalaya"] });
  if (holds(0) && lm() === 6) add("🪆", "நவராத்திரி ஆரம்பம்", "Navaratri begins", "hindu", { short: ["நவராத்திரி", "Navaratri"] });
  if (d.sr === 8 && lm() === 6) add("📚", "சரஸ்வதி / ஆயுத பூஜை", "Saraswathi / Ayudha Pooja", "hindu", { ...H, short: ["ஆயுத பூஜை", "Ayudha Pooja"] });
  if (tithiAt(atIST(iso, 15)) === 9 && lm() === 6) add("🏹", "விஜயதசமி", "Vijayadasami", "hindu", H);
  if (d.sr === 28 && lm() === 6) add("🪔", "தீபாவளி", "Deepavali", "hindu", H);
  if (d.sr === 5 && lm() === 7) add("🦚", "கந்த சஷ்டி (சூரசம்ஹாரம்)", "Kanda Sashti", "tamil", { short: ["கந்த சஷ்டி", "Kanda Sashti"] });
  if (tMid === 28 && lm() === 10) add("🕉️", "மகா சிவராத்திரி", "Maha Shivaratri", "hindu", { short: ["சிவராத்திரி", "Shivaratri"] });
  if (d.sr === 15 && lm() === 11) add("🎨", "ஹோலி", "Holi", "hindu");
  return out;
}

/** Easter Sunday (Gregorian, anonymous algorithm) as an ISO date. */
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
const nakAtSet = (t: Date) => nakAt(t);

/** All days of a month (month 1-12). */
export function getMonth(year: number, month: number): DayInfo[] {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => getDay(`${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`));
}

/** "காலை 6:32" / "6:32 AM" in IST. */
export function fmtTime(d: Date, lang: "ta" | "en") {
  const t = new Date(d.getTime() + IST);
  const h = t.getUTCHours();
  const mm = String(t.getUTCMinutes()).padStart(2, "0");
  const h12 = h % 12 || 12;
  if (lang === "en") return `${h12}:${mm} ${h < 12 ? "AM" : "PM"}`;
  const part = h < 4 ? "இரவு" : h < 12 ? "காலை" : h < 16 ? "மதியம்" : h < 19 ? "மாலை" : "இரவு";
  return `${part} ${h12}:${mm}`;
}
/** End time, with the date when it runs into the next day. */
export function fmtEnd(d: Date, iso: string, lang: "ta" | "en") {
  const day = new Date(d.getTime() + IST).toISOString().slice(0, 10);
  const time = fmtTime(d, lang);
  if (day === iso) return time;
  const [, mo, dd] = day.split("-");
  return `${Number(dd)}/${Number(mo)} ${time}`;
}

// ---------- births & deaths ----------

/** A moment from an IST date and optional "HH:MM" time (noon when unknown). */
export function istMoment(iso: string, time?: string | null) {
  const [h, m] = (time || "12:00").split(":").map(Number);
  return atIST(iso, h || 0, m || 0);
}

/** Sidereal ascendant (lagnam) sign 0..11 at a moment, for the village. */
function lagnaAt(t: Date) {
  const jd = t.getTime() / DAY + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const gmst = norm(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T);
  const lst = (norm(gmst + LOCATION.lon) * Math.PI) / 180;
  const eps = ((23.4392911 - 0.0130042 * T) * Math.PI) / 180;
  const phi = (LOCATION.lat * Math.PI) / 180;
  const asc = (Math.atan2(Math.cos(lst), -(Math.sin(lst) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) * 180) / Math.PI;
  return Math.floor(norm(asc - ayanamsa(t)) / 30);
}

export interface BirthInfo {
  nakshatra: number;
  pada: number; // 1-4
  rasi: number;
  lagna: number | null; // only with a birth time
  tithi: ReturnType<typeof tithiName>;
  tamil: { month: number; day: number; year: string; yearEn: string };
  weekday: number;
}

export function birthInfo(iso: string, time?: string | null): BirthInfo {
  const t = istMoment(iso, time);
  const ml = moonLon(t);
  // before sunrise the Tamil day is still the previous one
  const dayIso = t.getTime() < sunTimes(iso).rise.getTime() ? isoAddDays(iso, -1) : iso;
  const d = getDay(dayIso);
  return {
    nakshatra: Math.floor(ml / (360 / 27)),
    pada: (Math.floor(ml / (360 / 108)) % 4) + 1,
    rasi: Math.floor(ml / 30),
    lagna: time ? lagnaAt(t) : null,
    tithi: tithiName(tithiAt(t)),
    tamil: { month: d.tamil.month, day: d.tamil.day, year: d.tamil.year, yearEn: d.tamil.yearEn },
    weekday: d.weekday,
  };
}

/**
 * Next star birthday (ஜென்ம நட்சத்திரம்): the day in the same Tamil month whose
 * sunrise star is the birth star, on or after `from`.
 */
export function nextStarBirthday(nakshatra: number, tamilMonth: number, from = isoToday()): string | null {
  let iso = from;
  for (let i = 0; i < 400; i++) {
    const td = tamilDate(iso);
    if (td.month === tamilMonth && nakAt(sunTimes(iso).rise) === nakshatra) return iso;
    // skip quickly to the right Tamil month
    iso = isoAddDays(iso, td.month === tamilMonth ? 1 : Math.max(1, ((tamilMonth - td.month + 12) % 12) * 30 - td.day - 2));
  }
  return null;
}

export interface DeathInfo {
  tithi: ReturnType<typeof tithiName>;
  tamilMonth: number;
  /** The ceremony days after the death (day of death = day 1). */
  rites: { iso: string; ta: string; en: string }[];
}

/** Tamil day of the death (before sunrise counts as the previous day). */
function deathDayIso(iso: string, time?: string | null) {
  const t = istMoment(iso, time);
  return t.getTime() < sunTimes(iso).rise.getTime() ? isoAddDays(iso, -1) : iso;
}

export function deathInfo(iso: string, time?: string | null): DeathInfo {
  const t = istMoment(iso, time);
  const day = deathDayIso(iso, time);
  return {
    tithi: tithiName(tithiAt(t)),
    tamilMonth: tamilDate(day).month,
    rites: [
      { iso: isoAddDays(day, 2), ta: "பால் தெளித்தல் (3ஆம் நாள்)", en: "Paal theli (3rd day)" },
      { iso: isoAddDays(day, 15), ta: "கருமாதி (16ஆம் நாள்)", en: "Karumathi (16th day)" },
      { iso: isoAddDays(day, 29), ta: "30ஆம் நாள்", en: "30th day" },
    ],
  };
}

/**
 * Yearly thithi (திவசம்): in the Tamil month of the death, the day whose
 * afternoon (aparahna, ~2:30 pm) tithi is the tithi of the death.
 * Returns the next one on or after `from`.
 */
export function nextThithi(info: DeathInfo, deathIso: string, from = isoToday()): string | null {
  // never the same year as the death: the first thithi is about a year later
  const earliest = isoAddDays(deathIso, 300);
  let iso = from > earliest ? from : earliest;
  let fallback: string | null = null; // a day the tithi touches, if it never holds at 2:30 pm
  let inMonth = false;
  for (let i = 0; i < 480; i++) {
    const td = tamilDate(iso);
    if (td.month === info.tamilMonth) {
      inMonth = true;
      if (tithiAt(atIST(iso, 14, 30)) === info.tithi.idx) return iso;
      if (!fallback && getDay(iso).tithi.some((x) => x.value.idx === info.tithi.idx)) fallback = iso;
      iso = isoAddDays(iso, 1);
    } else {
      if (inMonth && fallback) return fallback;
      inMonth = false;
      fallback = null;
      iso = isoAddDays(iso, Math.max(1, ((info.tamilMonth - td.month + 12) % 12) * 30 - td.day - 2));
    }
  }
  return null;
}

// ---------- Gowri panchangam & nalla neram ----------
/**
 * Gowri names: [Tamil, English, good?]. Sequences per weekday (Sun..Sat), from
 * the Pambu Panchangam table (as published on drikpanchang, checked Dec 2026).
 * Day = sunrise→sunset in 8 equal parts; night = sunset→next sunrise in 8.
 */
export const GOWRI: [string, string, boolean][] = [
  ["அமிர்தம்", "Amirdha", true], // 0
  ["உத்தி", "Uthi", true], // 1
  ["ரோகம்", "Rogam", false], // 2
  ["லாபம்", "Laabam", true], // 3
  ["தனம்", "Dhanam", true], // 4
  ["சுகம்", "Sugam", true], // 5
  ["சோரம்", "Soram", false], // 6
  ["விஷம்", "Visham", false], // 7
];
const A = 0, U = 1, R = 2, L = 3, D = 4, S = 5, C = 6, V = 7;
const GOWRI_DAY = [
  [U, A, R, L, D, S, C, V], // Sun
  [A, V, R, L, D, S, C, U], // Mon
  [R, L, D, S, C, U, V, A], // Tue
  [L, D, S, C, V, U, A, R], // Wed
  [D, S, C, U, A, V, R, L], // Thu
  [S, C, U, V, A, R, L, D], // Fri
  [C, U, V, A, R, L, D, S], // Sat
];
const GOWRI_NIGHT = [
  [D, S, C, V, U, A, R, L],
  [S, C, U, A, V, R, L, D],
  [C, U, V, A, R, L, D, S],
  [U, A, R, L, D, S, C, V],
  [A, V, R, L, D, S, C, U],
  [R, L, D, S, C, U, V, A],
  [L, D, S, C, U, V, A, C],
];

export interface GowriSlot { name: number; start: Date; end: Date; good: boolean }

export function gowri(iso: string) {
  const { rise, set } = sunTimes(iso);
  const next = sunTimes(isoAddDays(iso, 1)).rise;
  const wd = new Date(iso + "T00:00:00Z").getUTCDay();
  const cut = (from: Date, to: Date, seq: number[]): GowriSlot[] => {
    const step = (to.getTime() - from.getTime()) / 8;
    return seq.map((n, i) => ({ name: n, start: new Date(from.getTime() + i * step), end: new Date(from.getTime() + (i + 1) * step), good: GOWRI[n][2] }));
  };
  return { day: cut(rise, set, GOWRI_DAY[wd]), night: cut(set, next, GOWRI_NIGHT[wd]) };
}

/**
 * Nalla neram: the good Gowri periods of the day and evening (till 10 pm) with
 * Rahu kalam, Yamagandam and Kuligai cut out; pieces shorter than 15 min dropped.
 */
export function nallaNeram(d: DayInfo): [Date, Date][] {
  const g = gowri(d.iso);
  const late = atIST(d.iso, 22).getTime();
  const bad = [d.rahu, d.yama, d.kuligai].map(([a, b]) => [a.getTime(), b.getTime()] as const);
  let pieces: [number, number][] = [...g.day, ...g.night]
    .filter((s) => s.good && s.start.getTime() < late)
    .map((s) => [s.start.getTime(), Math.min(s.end.getTime(), late)]);
  for (const [a, b] of bad) {
    pieces = pieces.flatMap(([x, y]): [number, number][] => {
      if (b <= x || a >= y) return [[x, y]];
      const out: [number, number][] = [];
      if (a > x) out.push([x, a]);
      if (b < y) out.push([b, y]);
      return out;
    });
  }
  // join touching pieces, drop slivers
  const merged: [number, number][] = [];
  for (const p of pieces.sort((p, q) => p[0] - q[0])) {
    const last = merged[merged.length - 1];
    if (last && p[0] - last[1] < 60_000) last[1] = Math.max(last[1], p[1]);
    else merged.push([...p]);
  }
  return merged.filter(([x, y]) => y - x >= 15 * 60_000).map(([x, y]) => [new Date(x), new Date(y)]);
}

/**
 * அடைப்பு (Danishta panchami): months the house is "closed" after a death,
 * by the star at the moment of death. Nakshatra index → months.
 * Source: the same list in Vikatan (2023) and two Tamil devotional blogs.
 */
const ADAIPPU: Record<number, number> = {
  22: 6, 23: 6, 24: 6, 25: 6, 26: 6, // அவிட்டம், சதயம், பூரட்டாதி, உத்திரட்டாதி, ரேவதி
  3: 4, // ரோகிணி
  2: 3, 11: 3, // கார்த்திகை, உத்திரம்
  4: 2, 13: 2, 6: 2, 15: 2, 20: 2, // மிருகசீரிடம், சித்திரை, புனர்பூசம், விசாகம், உத்திராடம்
};

export interface DeathCalc extends DeathInfo {
  nakshatra: number;
  pada: number;
  /** Months of adaippu (0 = none) and the last day, counted from the date of death. */
  adaippu: { months: number; until: string | null };
  tamil: { month: number; day: number; year: string; yearEn: string };
  weekday: number;
  /** Next few yearly thithi dates. */
  thithis: string[];
}

export function deathCalc(iso: string, time?: string | null): DeathCalc {
  const t = istMoment(iso, time);
  const ml = moonLon(t);
  const nak = Math.floor(ml / (360 / 27));
  const info = deathInfo(iso, time);
  const months = ADAIPPU[nak] || 0;
  let until: string | null = null;
  if (months) {
    const [y, m, d] = iso.split("-").map(Number);
    const end = new Date(Date.UTC(y, m - 1 + months, d));
    until = isoAddDays(end.toISOString().slice(0, 10), -1);
  }
  const day = getDay(deathDayIso(iso, time));
  const thithis: string[] = [];
  let from = iso;
  for (let i = 0; i < 3; i++) {
    const next = nextThithi(info, iso, from);
    if (!next) break;
    thithis.push(next);
    from = isoAddDays(next, 300);
  }
  return {
    ...info,
    nakshatra: nak,
    pada: (Math.floor(ml / (360 / 108)) % 4) + 1,
    adaippu: { months, until },
    tamil: { month: day.tamil.month, day: day.tamil.day, year: day.tamil.year, yearEn: day.tamil.yearEn },
    weekday: day.weekday,
    thithis,
  };
}

// ---------- birth extras: lords and dasa at birth ----------
const PLANETS: [string, string][] = [
  ["கேது", "Ketu"], ["சுக்கிரன்", "Venus"], ["சூரியன்", "Sun"], ["சந்திரன்", "Moon"], ["செவ்வாய்", "Mars"],
  ["ராகு", "Rahu"], ["குரு", "Jupiter"], ["சனி", "Saturn"], ["புதன்", "Mercury"],
];
const DASA_YEARS = [7, 20, 6, 10, 7, 18, 16, 19, 17];
/** Rasi lord, as an index into the planets list above. */
const RASI_LORD = [4, 1, 8, 3, 2, 8, 1, 4, 6, 7, 7, 6];
export const planetName = (i: number) => PLANETS[i];
export const nakshatraLord = (n: number) => n % 9;
export const rasiLord = (r: number) => RASI_LORD[r];

/** Vimshottari dasa running at birth and the balance left (years, months, days). */
export function birthDasa(iso: string, time?: string | null) {
  const ml = moonLon(istMoment(iso, time));
  const span = 360 / 27;
  const n = Math.floor(ml / span);
  const left = 1 - (ml - n * span) / span;
  const lord = n % 9;
  const yearsLeft = left * DASA_YEARS[lord];
  const y = Math.floor(yearsLeft);
  const mFloat = (yearsLeft - y) * 12;
  const m = Math.floor(mFloat);
  const d = Math.round((mFloat - m) * 30);
  return { lord, years: y, months: m, days: d };
}
