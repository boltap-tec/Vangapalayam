/**
 * Daily rasi palan (ராசி பலன்) by சந்திர கோசாரம்: the moon's house counted
 * from each rasi, with the classical results (Phaladeepika) for each house.
 * Good houses: 1, 3, 6, 7, 10, 11. House 8 is chandrashtamam.
 * It is a general guide for the rasi, not a personal horoscope.
 */
import { NAKSHATRA, type DayInfo } from "./panchang";

export const RASI_ICON = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];

type T = [string, string]; // [Tamil, English]
interface HouseResult {
  stars: number; // 1-5
  title: T;
  general: T;
  work: T;
  family: T;
  remedy: T;
}

const HOUSE: Record<number, HouseResult> = {
  1: {
    stars: 4,
    title: ["மனநிறைவான நாள்", "A contented day"],
    general: ["மனம் தெளிவாக இருக்கும். நல்ல உணவு, ஓய்வு கிடைக்கும். புதிய ஆடை, பொருள் வாங்கும் வாய்ப்பு.", "A clear mind. Good food and rest. A chance to buy new clothes or things."],
    work: ["வேலைகள் சீராக நடக்கும். பேச்சில் நிதானம் வெற்றி தரும்.", "Work goes smoothly. Calm words bring success."],
    family: ["குடும்பத்தில் மகிழ்ச்சி. உடல்நலம் நன்று.", "Happiness at home. Good health."],
    remedy: ["அம்மன் வழிபாடு மேலும் நலம் தரும்.", "Praying to Amman adds to the good."],
  },
  2: {
    stars: 2,
    title: ["செலவில் கவனம்", "Watch your spending"],
    general: ["எதிர்பாராத செலவுகள் வரலாம். சிறு தடைகள் ஏற்படலாம்; பொறுமை தேவை.", "Unexpected expenses may come. Small obstacles; be patient."],
    work: ["பணம் கொடுக்கல்-வாங்கலில் எச்சரிக்கை. கடன் கொடுப்பதைத் தவிர்க்கவும்.", "Be careful with money dealings. Avoid lending."],
    family: ["பேச்சில் கடுமை வேண்டாம்; குடும்பத்தில் அமைதி காக்கவும்.", "Avoid harsh words; keep peace at home."],
    remedy: ["விநாயகரை வழிபட்டு நாளைத் தொடங்கவும்.", "Start the day praying to Vinayagar."],
  },
  3: {
    stars: 4,
    title: ["வெற்றியும் வருமானமும்", "Success and income"],
    general: ["தைரியம் கூடும். எடுத்த காரியம் வெற்றி பெறும். நண்பர்கள், உடன்பிறந்தோர் உதவுவர்.", "More courage. Tasks succeed. Friends and siblings help."],
    work: ["பண வரவு உண்டு. சிறு பயணம் நன்மை தரும்.", "Money comes in. A short trip brings good."],
    family: ["உறவினர்களுடன் நல்லுறவு. உடல் சுறுசுறுப்பாக இருக்கும்.", "Good ties with relatives. Feeling active."],
    remedy: ["முருகன் வழிபாடு சிறப்பு.", "Praying to Murugan is good."],
  },
  4: {
    stars: 2,
    title: ["மனக்கவலை வரலாம்", "Some worry"],
    general: ["தேவையற்ற பயம், மனக்குழப்பம் வரலாம். முக்கிய முடிவுகளை ஒத்திவைக்கவும்.", "Needless fear or confusion. Put off big decisions."],
    work: ["வாகனம், சொத்து விஷயங்களில் கவனம். பயணத்தில் எச்சரிக்கை.", "Care with vehicles and property. Be careful when travelling."],
    family: ["தாயார் உடல்நலத்தில் கவனம். வீட்டில் பொறுமை காக்கவும்.", "Look after mother's health. Be patient at home."],
    remedy: ["துர்க்கை / அம்மன் வழிபாடு மனதுக்கு அமைதி தரும்.", "Praying to Durga / Amman brings peace of mind."],
  },
  5: {
    stars: 2,
    title: ["திட்டங்களில் தாமதம்", "Plans may be delayed"],
    general: ["எண்ணியவை தாமதமாகலாம். மனச்சோர்வு வரலாம்; அமைதியாக இருக்கவும்.", "Plans may be delayed. You may feel low; stay calm."],
    work: ["புதிய முதலீடு, ஊக வணிகம் வேண்டாம்.", "Avoid new investments or speculation."],
    family: ["பிள்ளைகளின் நலனில் கவனம் தேவை.", "Pay attention to the children's well-being."],
    remedy: ["குலதெய்வத்தை வழிபடவும்.", "Pray to the family deity (kuladeivam)."],
  },
  6: {
    stars: 4,
    title: ["எதிர்ப்புகள் விலகும்", "Obstacles clear away"],
    general: ["போட்டி, எதிர்ப்புகளில் வெற்றி. நோய் நீங்கி உடல்நலம் மேம்படும்.", "Victory over rivals. Health improves."],
    work: ["பண வரவு, பழைய கடன் வசூல் வாய்ப்பு. வேலையில் பாராட்டு.", "Money comes in; old dues may be recovered. Praise at work."],
    family: ["குடும்பத்தில் நிம்மதி.", "Peace at home."],
    remedy: ["ஆஞ்சநேயர் வழிபாடு சிறப்பு.", "Praying to Anjaneyar is good."],
  },
  7: {
    stars: 4,
    title: ["மகிழ்ச்சியும் மரியாதையும்", "Joy and respect"],
    general: ["சுகமான நாள். நல்ல உணவு, மதிப்பு, மரியாதை கிடைக்கும்.", "A comfortable day. Good food, respect and honour."],
    work: ["கூட்டுத் தொழில், ஒப்பந்தங்கள் நன்மை தரும். பயணம் இனிது.", "Partnerships and agreements go well. Pleasant travel."],
    family: ["கணவன்-மனைவி இடையே அன்பு கூடும்.", "More affection between husband and wife."],
    remedy: ["மகாலட்சுமி வழிபாடு நலம்.", "Praying to Mahalakshmi is good."],
  },
  8: {
    stars: 1,
    title: ["சந்திராஷ்டமம் — எச்சரிக்கை", "Chandrashtamam — take care"],
    general: ["சந்திராஷ்டம நாள். புதிய முயற்சிகள், சுப காரியங்கள், நீண்ட பயணம் தவிர்க்கவும்.", "Chandrashtamam day. Avoid new ventures, auspicious events and long trips."],
    work: ["வாக்குவாதம், கையெழுத்து, பெரிய செலவுகள் வேண்டாம்.", "Avoid arguments, signing papers and big spending."],
    family: ["உடல்நலத்தில் கவனம். பொறுமையாகப் பேசவும்.", "Take care of health. Speak patiently."],
    remedy: ["சிவன் / விநாயகர் வழிபாடு, அமைதியான தியானம் நல்லது.", "Pray to Shiva / Vinayagar; quiet prayer helps."],
  },
  9: {
    stars: 2,
    title: ["சோர்வு, தடைகள்", "Tiredness, obstacles"],
    general: ["உடல் சோர்வு, சிறு தடைகள் வரலாம். அதிக உழைப்பைத் தவிர்க்கவும்.", "Tiredness or small obstacles. Don't overwork."],
    work: ["எதிர்பார்த்த உதவி தாமதமாகலாம். பொறுமை வெற்றி தரும்.", "Expected help may be late. Patience wins."],
    family: ["தந்தை / பெரியவர்கள் ஆலோசனை நன்மை தரும்.", "Advice from father / elders helps."],
    remedy: ["கோவிலுக்குச் சென்று தீபம் ஏற்றவும்.", "Visit the temple and light a lamp."],
  },
  10: {
    stars: 5,
    title: ["காரிய வெற்றி", "Success in work"],
    general: ["எடுத்த காரியம் கைகூடும். செல்வாக்கு உயரும்.", "What you set out to do succeeds. Your standing rises."],
    work: ["வேலை, தொழிலில் முன்னேற்றம். அதிகாரிகள் ஆதரவு.", "Progress in job and business. Support from superiors."],
    family: ["குடும்பத்தில் உற்சாகம்.", "Cheer at home."],
    remedy: ["சூரிய நமஸ்காரம் / பெருமாள் வழிபாடு சிறப்பு.", "Surya namaskaram / praying to Perumal is good."],
  },
  11: {
    stars: 5,
    title: ["லாபமும் மகிழ்ச்சியும்", "Gains and happiness"],
    general: ["மிகச் சிறந்த நாள். எதிர்பார்த்த நல்ல செய்தி வரும்.", "A very good day. Good news you hoped for."],
    work: ["லாபம், வருமானம் உயரும். நண்பர்கள் மூலம் நன்மை.", "Profits and income rise. Good through friends."],
    family: ["மகிழ்ச்சி, கொண்டாட்டம். உடல்நலம் சிறப்பு.", "Joy and celebration. Very good health."],
    remedy: ["நன்றியுடன் குலதெய்வ வழிபாடு.", "Thank the family deity with a prayer."],
  },
  12: {
    stars: 2,
    title: ["செலவு, அலைச்சல்", "Expenses and running around"],
    general: ["செலவுகள் கூடும். அலைச்சல், தூக்கமின்மை வரலாம்.", "More spending. Running around, poor sleep."],
    work: ["தேவையற்ற செலவைக் குறைக்கவும். ஆவணங்களில் கவனம்.", "Cut needless spending. Care with documents."],
    family: ["தொலைதூரப் பயணம் / ஆன்மிகச் செலவு வரலாம்.", "A long trip or spending on worship may come."],
    remedy: ["அன்னதானம் / ஏழைகளுக்கு உதவுவது நலம் தரும்.", "Giving food / helping the poor brings good."],
  },
};

/** "அசுவினி, பரணி, கார்த்திகை 1ம் பாதம்" — the stars (with padas) that make up a rasi. */
export function rasiStars(rasi: number, lang: "ta" | "en") {
  const out: string[] = [];
  for (let n = 0; n < 27; n++) {
    const padas = [0, 1, 2, 3].filter((p) => Math.floor((n * 4 + p) / 9) === rasi).map((p) => p + 1);
    if (!padas.length) continue;
    const name = NAKSHATRA[n][lang === "ta" ? 0 : 1];
    if (padas.length === 4) out.push(name);
    else if (lang === "ta") out.push(`${name} ${padas.join(", ")} பாதம்`);
    else out.push(`${name} pada ${padas.join(", ")}`);
  }
  return out.join(", ");
}

export interface Palan extends HouseResult {
  house: number;
  /**
   * When the moon changes sign during the waking day: the result for the other
   * part. `before` = it applies until `at`; otherwise from `at`.
   */
  other?: { at: Date; before: boolean; house: number; stars: number; title: T };
}

export function rasiPalan(d: DayInfo, rasi: number): Palan {
  const houseOf = (moon: number) => ((moon - rasi + 12) % 12) + 1;
  const [first, second] = d.moonSigns;
  // the main result follows the sign the moon is in at midday
  const noon = new Date(Date.parse(d.iso + "T12:00:00+05:30"));
  const mainIsSecond = !!second && first.end.getTime() <= noon.getTime();
  const main = mainIsSecond ? second : first;
  const house = houseOf(main.value);
  const out: Palan = { ...HOUSE[house], house };
  if (mainIsSecond) {
    const h = houseOf(first.value);
    out.other = { at: first.end, before: true, house: h, stars: HOUSE[h].stars, title: HOUSE[h].title };
  } else if (second && first.end.getTime() < d.sunset.getTime() + 4 * 3600_000) {
    // a change in the evening (before ~10 pm) is worth a line
    const h = houseOf(second.value);
    out.other = { at: first.end, before: false, house: h, stars: HOUSE[h].stars, title: HOUSE[h].title };
  }
  return out;
}
