// Animated thank-you greeting for one donor or a group: an upright MP4 made on the
// phone itself (WebCodecs), using the same artwork as the poster. Nothing is
// uploaded. Phones that can't make H.264 video get VideoUnsupported.
import { photoUrl } from "./supabase";
import { rupees } from "./format";
import { donorPhotoPath } from "./donorPhotos";
import { circlePhoto, donorCard, fit, lamp, loadFonts, loadImage, sortDonors, splitDonorName, twoLines, type Fonts, type PosterOptions } from "./donorPoster";
import type { Donation } from "./types";

const W = 1080; // drawing units, same as the poster
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
const K = OUT_W / W;
const FPS = 30;
const SECONDS = 13; // the length of the song; only a long donor list runs longer
const PER_PAGE = 10; // donor cards on screen at once
const PAGE_SECONDS = 3.4; // least time to read one screen of cards
const BITRATE = 3_000_000;
const GOLD = "#e8c25a";
const TITLE = "#ffd766";

type Ctx = CanvasRenderingContext2D;
export class VideoUnsupported extends Error {}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** 0 → 1 between two times, slowing down at the end. */
const ease = (t: number, from: number, to: number) => 1 - Math.pow(1 - clamp((t - from) / (to - from)), 3);
/** Like ease, but goes a little past the end and settles back. */
const pop = (t: number, from: number, to: number) => {
  const x = clamp((t - from) / (to - from)) - 1;
  return 1 + 2.4 * x * x * x + 1.4 * x * x;
};
/** Fixed pseudo-random number, so every video looks the same. */
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A layer drawn once and then only copied, which keeps slow phones fast. */
function layer(w: number, h: number, draw: (c: Ctx) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * K);
  canvas.height = Math.ceil(h * K);
  const c = canvas.getContext("2d")!;
  c.scale(K, K);
  draw(c);
  return canvas;
}

function text(c: Ctx, s: string, x: number, y: number, font: string, color: string | CanvasGradient) {
  c.font = font;
  c.fillStyle = color;
  c.textAlign = "center";
  c.fillText(s, x, y);
}

function marigold(c: Ctx, x: number, y: number, r: number, outer: string, inner: string) {
  for (const [count, at, size, color] of [[10, 0.68, 0.34, outer], [8, 0.36, 0.28, inner]] as const) {
    c.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      c.beginPath();
      c.arc(x + Math.cos(a) * r * at, y + Math.sin(a) * r * at, r * size, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.fillStyle = "#b8560f";
  c.beginPath();
  c.arc(x, y, r * 0.2, 0, Math.PI * 2);
  c.fill();
}

function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function star(c: Ctx, x: number, y: number, r: number, alpha: number) {
  c.globalAlpha = alpha;
  c.fillStyle = "#fff6cf";
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const d = i % 2 ? r * 0.16 : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.fill();
  c.globalAlpha = 1;
}

const FLAMES = [[160, 284], [205, 276], [250, 284], [829, 284], [875, 276], [920, 284]]; // lamp flames in donor-poster-top.svg
const PHOTO = { x: W / 2, y: 1022, r: 190, ring: 226 };
const PLATE = { x: 90, y: 1306, w: W - 180, h: 262 };

// Where each piece of the tower lands (y) and half its width, bottom piece first
const LANDING = [[512, 150], [490, 128], [431, 108], [380, 90], [334, 74], [292, 60], [255, 54]];
const PIECE_AT = [0.2, 0.55, 0.95, 1.35, 1.75, 2.15, 2.55, 2.95, 3.03, 3.11, 3.19, 3.27]; // base, 5 tiers, dome, 5 kalasams
const LIT = 3.6; // building finished: the lamps are lit

type Art = { rest: HTMLImageElement; pieces: HTMLImageElement[]; flames: HTMLImageElement; bottom: HTMLImageElement };
let art: Promise<Art> | null = null;

/** Takes the poster artwork apart, so the temple can be built up piece by piece. */
function artwork(): Promise<Art> {
  art ??= (async () => {
    const svg = await (await fetch("/donor-poster-top.svg")).text();
    const pick = (change: (root: Element, tower: Element, lamps: Element[]) => void) => {
      const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
      const [tower, ...lamps] = Array.from(root.children).filter((e) => e.tagName === "g" && e.hasAttribute("transform")).slice(-3);
      change(root, tower, lamps);
      return loadImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(root)));
    };
    const only = (root: Element, keep: Element[]) => Array.from(root.children).forEach((e) => e.tagName !== "defs" && !keep.includes(e) && e.remove());
    const flames = (lamp: Element) => Array.from(lamp.children).slice(-6);
    // A new piece starts at every gold wall; the last five shapes are the kalasams
    const pieceOf = (tower: Element) => {
      const all = Array.from(tower.children);
      let n = 0;
      return all.map((e, i) => (i >= all.length - 5 ? 7 + i - (all.length - 5) : e.tagName === "path" && e.getAttribute("fill") === "url(#g)" ? ++n : n));
    };
    const [rest, lit, bottom, ...pieces] = await Promise.all([
      pick((_, tower, lamps) => {
        tower.remove();
        lamps.forEach((l) => flames(l).forEach((e) => e.remove()));
      }),
      pick((root, _, lamps) => {
        only(root, lamps);
        lamps.forEach((l) => {
          const keep = flames(l);
          Array.from(l.children).forEach((e) => !keep.includes(e) && e.remove());
        });
      }),
      loadImage("/donor-poster-bottom.svg"),
      ...PIECE_AT.map((_, n) =>
        pick((root, tower) => {
          only(root, [tower]);
          const of = pieceOf(tower);
          Array.from(tower.children).forEach((e, i) => of[i] !== n && e.remove());
        })
      ),
    ]);
    return { rest, pieces, flames: lit, bottom };
  })();
  art.catch(() => (art = null));
  return art;
}

/** cover = the moment shown as the video's thumbnail. */
type Scene = { seconds: number; cover: number; draw: (c: Ctx, t: number) => void };

/** What both videos share: temple backdrop, lamps, title, falling petals and blessing. */
function buildStage(f: Fonts, { rest, pieces, flames, bottom }: Art, heading: string, subheading: string, speed = 1) {
  const tower = pieces.map((img) => layer(W, 760, (c) => c.drawImage(img, 0, 0, W, 760)));
  const fire = layer(W, 760, (c) => c.drawImage(flames, 0, 0, W, 760));
  const story = layer(W, 190, (c) => {
    text(c, "உங்கள் நன்கொடையால்", W / 2, 66, `700 46px ${f.display}`, "#fff3d0");
    text(c, "உயர்ந்து நிற்கும் நம் கோவில்", W / 2, 142, `800 56px ${f.display}`, TITLE);
  });
  const back = layer(W, H, (c) => {
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#14654c");
    bg.addColorStop(0.4, "#0c4533");
    bg.addColorStop(1, "#062419");
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = GOLD;
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(18, 18, W - 36, H - 36, 26);
    c.stroke();
    c.drawImage(rest, 0, 0, W, 760);
    c.drawImage(bottom, 0, H - 340, W, 340);
    text(c, "ஓம் ஸ்ரீ பகவதி அம்மன் துணை", W / 2, 154, `700 29px ${f.body}`, "#ffe59a");
    text(c, "வாங்கப்பாளையம் திருக்கோவில்", W / 2, 568, `700 38px ${f.display}`, "#ffffff");
  });
  const title = layer(W, 130, (c) => text(c, heading, W / 2, 88, `800 80px ${f.display}`, TITLE));
  const sub = layer(W, 60, (c) => text(c, subheading, W / 2, 36, `600 27px ${f.body}`, "#e9f3ec"));
  const blessing = layer(W, 130, (c) => {
    text(c, "அம்மனின் இனிய அருளும் ஆசீர்வாதமும்", W / 2, 40, `600 31px ${f.body}`, "#f3f7f2");
    text(c, "உங்கள் குடும்பத்தில் எப்போதும் நிலவட்டும்", W / 2, 92, `600 31px ${f.body}`, "#f3f7f2");
  });
  const petals = ["#f7931e", "#ffc933", "#e8477c", "#ffb0c8"].map((color) =>
    layer(44, 60, (c) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(22, 2);
      c.bezierCurveTo(48, 18, 42, 50, 22, 58);
      c.bezierCurveTo(2, 50, -4, 18, 22, 2);
      c.fill();
      c.strokeStyle = "rgba(255,255,255,.35)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(22, 10);
      c.lineTo(22, 48);
      c.stroke();
    })
  );

  const put = (c: Ctx, l: HTMLCanvasElement, cx: number, cy: number, scale = 1, angle = 0, alpha = 1) => {
    if (alpha <= 0 || scale <= 0) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy);
    c.rotate(angle);
    c.scale(scale / K, scale / K);
    c.drawImage(l, -l.width / 2, -l.height / 2);
    c.restore();
  };

  // A light sweeping across a layer touches only what is drawn there
  const work = document.createElement("canvas");
  const shiny = (l: HTMLCanvasElement, at: number) => {
    if (at <= 0 || at >= 1) return l;
    work.width = l.width; // also clears it
    work.height = l.height;
    const c = work.getContext("2d")!;
    c.drawImage(l, 0, 0);
    c.globalCompositeOperation = "source-atop";
    const x = -0.2 * l.width + 1.4 * l.width * at;
    const g = c.createLinearGradient(x - 70, 0, x + 70, 40);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255,.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, l.width, l.height);
    return work;
  };

  const drawPetals = (c: Ctx, t: number, from: number, to: number, edges = false) => {
    for (let i = from; i < to; i++) {
      const size = 0.55 + rnd(i, 1) * 0.6;
      const y = ((rnd(i, 2) + t * (0.1 + rnd(i, 3) * 0.08)) % 1) * (H + 160) - 80;
      const x = edges ? (i % 2 ? W - 50 : 50) + Math.sin(t * 1.5 + i) * 30 : rnd(i, 4) * W + Math.sin(t * 1.5 + i) * 46;
      put(c, petals[i % petals.length], x, y, size, t * (0.6 + rnd(i, 5)) + i, 0.9);
    }
  };

  return {
    put,
    shiny,
    /** Everything behind the donor. */
    behind(c: Ctx, t: number) {
      c.setTransform(K, 0, 0, K, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      c.drawImage(back, 0, 0, W, H);
      const b = t * speed; // time in the building story
      const lit = ease(b, LIT, LIT + 0.5);

      // A faint plan of the temple, then each piece comes down into its place
      c.globalAlpha = 0.13 * (1 - lit);
      tower.forEach((l) => c.drawImage(l, 0, 0, W, 760));
      tower.forEach((l, i) => {
        const x = clamp((b - PIECE_AT[i]) / 0.38);
        if (!x) return;
        c.globalAlpha = clamp(x * 2.5);
        c.drawImage(l, 0, (1 - x * x) * -110, W, 760);
      });
      c.globalAlpha = lit;
      c.drawImage(fire, 0, 0, W, 760);
      c.globalAlpha = 1;
      LANDING.forEach(([y, half], i) => {
        const x = (b - PIECE_AT[i] - 0.36) / 0.45; // golden dust where it lands
        if (x <= 0 || x >= 1) return;
        for (const side of [-1, 1])
          for (let n = 0; n < 4; n++) star(c, W / 2 + side * (half + x * (30 + n * 16)), y - x * n * 14, 13 - n * 2, (1 - x) * 0.9);
      });

      // Lamps and temple breathe with light, brightest at the moment they are lit
      c.globalCompositeOperation = "lighter";
      const flash = clamp((b - LIT) / 0.25) * (1 - clamp((b - LIT - 0.25) / 1.1));
      glow(c, W / 2, 350, 330 + flash * 170, "255,200,90", lit * (0.16 + 0.08 * Math.sin(t * 2.4)) + flash * 0.36);
      FLAMES.forEach(([x, y], i) => {
        const k = 0.5 + 0.25 * Math.sin(t * 11 + i * 2.1) + 0.2 * Math.sin(t * 17.3 + i);
        glow(c, x + Math.sin(t * 9 + i) * 2, y, 52 + k * 26, "255,186,70", lit * (0.3 + k * 0.35));
      });
      c.globalCompositeOperation = "source-over";
    },
    heading(c: Ctx, t: number) {
      drawPetals(c, t, 0, 12);
      put(c, shiny(title, t < 5 ? (t - 0.3) / 1.2 : ((t - 7.2) % 6) / 1.2), W / 2, 622, 0.94 + 0.06 * ease(t, 0, 1));
      put(c, sub, W / 2, 716);
    },
    /** The words shown while the temple is being built. */
    story(c: Ctx, t: number, leaveAt: number) {
      const leave = ease(t, leaveAt, leaveAt + 0.5);
      put(c, story, W / 2, 1040 - leave * 50, 1, 0, 1 - leave);
    },
    /** Flowers poured from above, as at a kumbabishekam. They fade out before crossing a face at (x, y). */
    shower(c: Ctx, t: number, from: number, to: number, spread: number, floor: number, face?: { x: number; y: number; r: number }) {
      for (let i = 0; i < 90; i++) {
        const age = t - from - rnd(i, 11) * (to - from);
        if (age <= 0) continue;
        const y = 748 + age * 150 + age * age * 110; // starts below the title
        if (y > floor) continue;
        const x = W / 2 + (rnd(i, 12) * 2 - 1) * spread + Math.sin(age * 3 + i) * 18;
        const near = face ? clamp((Math.hypot(x - face.x, y - face.y) - face.r) / 40) : 1;
        put(c, petals[i % petals.length], x, y, 0.45 + rnd(i, 13) * 0.4, age * 3 + i, near * clamp(age * 4) * clamp((floor - y) / 120));
      }
    },
    front(c: Ctx, t: number, blessAt: number) {
      const b = ease(t, blessAt, blessAt + 1.2);
      put(c, blessing, W / 2, 1674 + (1 - b) * 40, 1, 0, b);
      drawPetals(c, t, 12, 20, true); // never across the face or name
    },
  };
}

const donorPicture = (d: Donation, o: PosterOptions) =>
  o.showPhotos && o.photos[d.id] ? loadImage(photoUrl(donorPhotoPath(d.id), o.photos[d.id])!).catch(() => null) : Promise.resolve(null);

/** One donor: photo in a marigold garland, then the name plate. */
async function oneDonorScene(d: Donation, o: PosterOptions): Promise<Scene> {
  const [name, place] = splitDonorName(d.name);
  const [f, art, photo] = await Promise.all([loadFonts("நன்கொடை A ₹0" + d.name), artwork(), donorPicture(d, o)]);
  const stage = buildStage(f, art, "மனமார்ந்த நன்றி!", "புனிதப் பணிகளுக்கு நன்கொடை வழங்கியமைக்கு");
  const { put, shiny } = stage;

  const S = 560; // square that holds the photo ring
  const garland = layer(S, S, (c) => {
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [p, q] = i % 2 ? ["#f28a12", "#ffc02e"] : ["#ffc21f", "#f58a14"];
      marigold(c, S / 2 + Math.cos(a) * PHOTO.ring, S / 2 + Math.sin(a) * PHOTO.ring, 34, p, q);
    }
  });
  const face = layer(S, S, (c) => {
    if (photo) return circlePhoto(c, photo, S / 2, S / 2, PHOTO.r, 10);
    c.fillStyle = "#cf9822";
    c.beginPath();
    c.arc(S / 2, S / 2, PHOTO.r + 10, 0, Math.PI * 2);
    c.fill();
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, PHOTO.r);
    g.addColorStop(0, "#8e1538");
    g.addColorStop(1, "#3d0717");
    c.fillStyle = g;
    c.beginPath();
    c.arc(S / 2, S / 2, PHOTO.r, 0, Math.PI * 2);
    c.fill();
    lamp(c, S / 2, S / 2, 230);
  });
  const rays = layer(1100, 1100, (c) => {
    c.translate(550, 550);
    const g = c.createRadialGradient(0, 0, 120, 0, 0, 540);
    g.addColorStop(0, "rgba(255,206,92,.55)");
    g.addColorStop(1, "rgba(255,206,92,0)");
    c.fillStyle = g;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 540, a, a + Math.PI / 24 + (i % 2) * 0.06);
      c.fill();
    }
  });
  const plate = layer(PLATE.w, PLATE.h, (c) => {
    const mid = PLATE.w / 2;
    const g = c.createLinearGradient(0, 0, PLATE.w, 0);
    g.addColorStop(0, "#5a0c24");
    g.addColorStop(0.5, "#9b1a40");
    g.addColorStop(1, "#5a0c24");
    c.beginPath();
    c.roundRect(3, 3, PLATE.w - 6, PLATE.h - 6, 34);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = GOLD;
    c.lineWidth = 5;
    c.stroke();
    c.beginPath();
    c.roundRect(14, 14, PLATE.w - 28, PLATE.h - 28, 26);
    c.lineWidth = 1.5;
    c.stroke();

    const width = PLATE.w - 90;
    const nameFont = (p: number) => `800 ${p}px ${f.display}`;
    const np = fit(c, name, nameFont, 66, 40, width);
    const lines = twoLines(c, name, width).map((s) => ({ s, font: nameFont(np), color: TITLE, h: np * 1.22 }));
    if (place) {
      const bodyFont = (p: number) => `600 ${p}px ${f.body}`;
      const pp = fit(c, place, bodyFont, 31, 22, width);
      lines.push({ s: twoLines(c, place, width)[0], font: bodyFont(pp), color: "#ffe9c4", h: pp * 1.5 });
    }
    if (o.showAmounts) lines.push({ s: rupees(d.amount), font: `700 ${lines.length > 2 ? 44 : 58}px ${f.body}`, color: "#ffffff", h: lines.length > 2 ? 56 : 80 });
    let y = PLATE.h / 2 - lines.reduce((a, l) => a + l.h, 0) / 2;
    for (const l of lines) {
      text(c, l.s, mid, y + l.h * 0.76, l.font, l.color);
      y += l.h;
    }
  });

  const draw = (c: Ctx, t: number) => {
    stage.behind(c, t);
    const show = pop(t, 4.9, 6.1);
    const seen = clamp((t - 4.9) / 0.4);
    c.globalCompositeOperation = "lighter";
    put(c, rays, PHOTO.x, PHOTO.y, 0.6 + 0.4 * clamp(show), t * 0.18, seen * (0.75 + 0.2 * Math.sin(t * 2)));
    c.globalCompositeOperation = "source-over";
    stage.heading(c, t);
    stage.story(c, t, 3.9);

    // The temple's light travels from the kalasam to the donor, and the photo opens from it
    const go = (t - 4) / 0.95;
    if (go > 0 && go < 1.25) {
      c.globalCompositeOperation = "lighter";
      for (let n = 0; n < 9; n++) {
        const at = clamp(go - n * 0.035);
        const k = at * at * (3 - 2 * at);
        glow(c, PHOTO.x + Math.sin(k * Math.PI) * 150, 190 + (PHOTO.y - 190) * k, 80 - n * 7 + clamp(go - 1) * 900, "255,222,130", (0.75 - n * 0.08) * (1 - clamp((go - 1) * 4)));
      }
      c.globalCompositeOperation = "source-over";
    }

    put(c, garland, PHOTO.x, PHOTO.y, show, (1 - clamp(show)) * -2 + t * 0.1, seen);
    put(c, shiny(face, (t - 6.2) / 1.2), PHOTO.x, PHOTO.y, show, 0, seen);

    const rise = ease(t, 6.5, 7.5);
    put(c, shiny(plate, t < 9.5 ? (t - 7.6) / 1.3 : (t - 10.6) / 1.3), W / 2, PLATE.y + PLATE.h / 2 + (1 - rise) * 130, 0.9 + 0.1 * rise, 0, rise);

    for (let i = 0; i < 26; i++) {
      const life = (t - 6 - rnd(i, 7) * 6) / 0.9;
      if (life <= 0 || life >= 1) continue;
      const a = rnd(i, 8) * Math.PI * 2;
      star(c, PHOTO.x + Math.cos(a) * 275, PHOTO.y + Math.sin(a) * 250, 14 + 22 * Math.sin(life * Math.PI), Math.sin(life * Math.PI));
    }
    stage.shower(c, t, 5.9, 9.4, 300, 1300, { ...PHOTO, r: PHOTO.r });
    stage.front(c, t, 8.2);
  };
  return { seconds: SECONDS, cover: 12, draw };
}

/** Several donors: their cards come in one after another, a screenful at a time. */
async function groupScene(donors: Donation[], o: PosterOptions): Promise<Scene> {
  const sorted = sortDonors(donors, o.showAmounts);
  const [f, art, pics] = await Promise.all([
    loadFonts("நன்கொடை A ₹0" + sorted.map((d) => d.name).join("")),
    artwork(),
    Promise.all(sorted.map((d) => donorPicture(d, o))),
  ]);
  const stage = buildStage(f, art, "நன்கொடையாளர்கள்", "புனிதப் பணிகளுக்கு நன்கொடை வழங்கிய நல்லுள்ளங்கள்", 1.35);
  const thanks = layer(W, 80, (c) => text(c, "மனமார்ந்த நன்றி!", W / 2, 54, `800 46px ${f.display}`, TITLE));

  const anyPhoto = pics.some(Boolean);
  const oneCol = sorted.length <= 4;
  const gap = 14;
  const w = oneCol ? W - 88 : (W - 88 - gap) / 2;
  const h = oneCol ? (anyPhoto ? 180 : 132) : 140;
  const cards = sorted.map((d, i) => layer(w, h, (c) => donorCard(c, d, pics[i], { x: 2, y: 2, w: w - 4, h: h - 4, oneCol, anyPhoto, showAmounts: o.showAmounts, f })));

  // Even-sized screens, so the last one isn't left with a single name
  const count = Math.ceil(cards.length / PER_PAGE);
  const per = oneCol ? cards.length : Math.ceil(cards.length / count / 2) * 2;
  const pages: HTMLCanvasElement[][] = [];
  for (let i = 0; i < cards.length; i += per) pages.push(cards.slice(i, i + per));
  const first = 3.1; // after the temple is built
  const seconds = Math.max(SECONDS, first + pages.length * PAGE_SECONDS);
  const each = (seconds - first) / pages.length;

  const draw = (c: Ctx, t: number) => {
    stage.behind(c, t);
    stage.heading(c, t);
    stage.story(c, t, 2.7);
    stage.shower(c, t, 2.7, 5.4, 500, 1700);
    pages.forEach((page, n) => {
      const local = t - first - n * each;
      if (local < 0 || local > each) return;
      const leave = n < pages.length - 1 ? ease(local, each - 0.4, each) : 0; // the last screen stays
      const rows = oneCol ? page.length : Math.ceil(page.length / 2);
      const y0 = 1160 - (rows * (h + gap) - gap) / 2;
      page.forEach((card, i) => {
        const at = i * 0.13;
        const come = ease(local, at, at + 0.6);
        const alone = !oneCol && i === page.length - 1 && i % 2 === 0;
        const x = oneCol || alone ? W / 2 : 44 + w / 2 + (i % 2) * (w + gap);
        const y = y0 + (oneCol ? i : Math.floor(i / 2)) * (h + gap) + h / 2;
        stage.put(c, stage.shiny(card, (local - 1.5 - at) / 0.9), x, y + (1 - come) * 70 - leave * 40, 0.9 + 0.1 * come, 0, come * (1 - leave));
      });
    });
    for (let i = 0; i < seconds * 2; i++) {
      const life = (t - 3 - rnd(i, 7) * (seconds - 4)) / 0.9;
      if (life <= 0 || life >= 1) continue;
      const a = Math.PI + rnd(i, 8) * Math.PI; // around the temple tower
      star(c, W / 2 + Math.cos(a) * 250, 400 + Math.sin(a) * 210, 12 + 18 * Math.sin(life * Math.PI), Math.sin(life * Math.PI));
    }
    stage.put(c, thanks, W / 2, 1566, 1, 0, ease(t, 3.4, 4.4));
    stage.front(c, t, 4);
  };
  return { seconds, cover: first + each - 0.45, draw }; // the first screen of donors, all in place
}

/** The song for the video (used with permission), cut to its length with soft ends. Null if it can't be loaded. */
async function song(seconds: number): Promise<AudioBuffer | null> {
  try {
    const res = await fetch("/donor-video-music.mp3");
    if (!res.ok) return null;
    const ac = new OfflineAudioContext(1, Math.ceil(48000 * seconds), 48000);
    const music = ac.createBufferSource();
    music.buffer = await ac.decodeAudioData(await res.arrayBuffer());
    music.loop = seconds > music.buffer.duration; // long donor list: play it again
    const level = 1.8; // the recording is quiet
    const vol = ac.createGain();
    vol.gain.setValueAtTime(0, 0);
    vol.gain.linearRampToValueAtTime(level, 0.25);
    vol.gain.setValueAtTime(level, seconds - 1.5);
    vol.gain.linearRampToValueAtTime(0, seconds - 0.05);
    music.connect(vol).connect(ac.destination);
    music.start(0);
    return await ac.startRendering();
  } catch {
    return null;
  }
}

/** Make the MP4. onProgress gets 0–1. Stop early with the signal. */
export async function makeDonorVideo(donors: Donation[], o: PosterOptions, onProgress: (p: number) => void, signal: AbortSignal): Promise<Blob> {
  const mb = await import("mediabunny");
  if (!(await mb.canEncodeVideo("avc", { width: OUT_W, height: OUT_H, bitrate: BITRATE }))) throw new VideoUnsupported();
  const { seconds, cover, draw } = donors.length === 1 ? await oneDonorScene(donors[0], o) : await groupScene(donors, o);
  signal.throwIfAborted();

  const canvas = document.createElement("canvas");
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext("2d", { alpha: false })!;

  const target = new mb.BufferTarget();
  const out = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new mb.CanvasSource(canvas, { codec: "avc", bitrate: BITRATE });
  out.addVideoTrack(video, { frameRate: FPS });
  // Some phones can't make AAC sound: the video is then silent
  const music = await song(seconds);
  const sound = music && (await mb.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 48000, bitrate: 96_000 }).catch(() => false))
    ? new mb.AudioBufferSource({ codec: "aac", bitrate: 96_000 })
    : null;
  if (sound) out.addAudioTrack(sound);

  try {
    await out.start();
    if (sound && music) {
      await sound.add(music);
      sound.close();
    }
    const frames = Math.round(FPS * seconds);
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      // WhatsApp takes the first frame as the thumbnail: that one frame is the finished
      // picture (too short to notice), and the story starts from the next
      draw(ctx, i === 0 ? cover : (i - 1) / FPS);
      await video.add(i / FPS, 1 / FPS, i < 2 ? { keyFrame: true } : undefined);
      if (i % 6 === 0) {
        onProgress(i / frames);
        await new Promise((r) => setTimeout(r)); // let the screen update
      }
    }
    await out.finalize();
  } catch (e) {
    await out.cancel().catch(() => {});
    throw e;
  }
  onProgress(1);
  return new Blob([target.buffer!], { type: "video/mp4" });
}
