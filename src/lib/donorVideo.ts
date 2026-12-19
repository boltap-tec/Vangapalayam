// Animated thank-you greeting for one donor: a short upright MP4 made on the
// phone itself (WebCodecs), using the same artwork as the poster. Nothing is
// uploaded. Phones that can't make H.264 video get VideoUnsupported.
import { photoUrl } from "./supabase";
import { rupees } from "./format";
import { strike } from "./sound";
import { donorPhotoPath } from "./donorPhotos";
import { circlePhoto, fit, lamp, loadFonts, loadImage, splitDonorName, twoLines, type PosterOptions } from "./donorPoster";
import type { Donation } from "./types";

const W = 1080; // drawing units, same as the poster
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
const K = OUT_W / W;
const FPS = 30;
export const VIDEO_SECONDS = 7;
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

/** Loads everything and returns a function that draws the picture at time t (seconds). */
async function buildScene(d: Donation, o: PosterOptions) {
  const [name, place] = splitDonorName(d.name);
  const [f, top, bottom, photo] = await Promise.all([
    loadFonts("நன்கொடை A ₹0" + d.name),
    loadImage("/donor-poster-top.svg"),
    loadImage("/donor-poster-bottom.svg"),
    o.showPhotos && o.photos[d.id] ? loadImage(photoUrl(donorPhotoPath(d.id), o.photos[d.id])!).catch(() => null) : null,
  ]);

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
    c.drawImage(top, 0, 0, W, 760);
    c.drawImage(bottom, 0, H - 340, W, 340);
    text(c, "ஓம் ஸ்ரீ பகவதி அம்மன் துணை", W / 2, 154, `700 29px ${f.body}`, "#ffe59a");
    text(c, "வாங்கப்பாளையம் திருக்கோவில்", W / 2, 568, `700 38px ${f.display}`, "#ffffff");
  });
  const title = layer(W, 130, (c) => text(c, "மனமார்ந்த நன்றி!", W / 2, 88, `800 80px ${f.display}`, TITLE));
  const sub = layer(W, 60, (c) => text(c, "புனிதப் பணிகளுக்கு நன்கொடை வழங்கியமைக்கு", W / 2, 36, `600 27px ${f.body}`, "#e9f3ec"));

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

  return (c: Ctx, t: number) => {
    c.setTransform(K, 0, 0, K, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.drawImage(back, 0, 0, W, H);

    // Lamps and temple breathe with light
    c.globalCompositeOperation = "lighter";
    glow(c, W / 2, 350, 330, "255,190,80", 0.16 + 0.08 * Math.sin(t * 2.4));
    FLAMES.forEach(([x, y], i) => {
      const k = 0.5 + 0.25 * Math.sin(t * 11 + i * 2.1) + 0.2 * Math.sin(t * 17.3 + i);
      glow(c, x + Math.sin(t * 9 + i) * 2, y, 52 + k * 26, "255,186,70", 0.3 + k * 0.35);
    });
    const show = pop(t, 0.9, 1.9);
    const seen = clamp((t - 0.9) / 0.3);
    put(c, rays, PHOTO.x, PHOTO.y, 0.6 + 0.4 * clamp(show), t * 0.22, seen * (0.75 + 0.2 * Math.sin(t * 2)));
    c.globalCompositeOperation = "source-over";

    drawPetals(c, t, 0, 12); // behind

    // The title is there from the first frame: WhatsApp uses that frame as the cover
    put(c, shiny(title, (t - 0.2) / 1), W / 2, 622, 0.94 + 0.06 * ease(t, 0, 0.8));
    put(c, sub, W / 2, 716);

    put(c, garland, PHOTO.x, PHOTO.y, show, (1 - clamp(show)) * -2 + t * 0.12, seen);
    put(c, shiny(face, (t - 2) / 1), PHOTO.x, PHOTO.y, show, 0, seen);

    const rise = ease(t, 2, 2.8);
    put(c, shiny(plate, t < 4.5 ? (t - 2.8) / 1 : (t - 5) / 1.1), W / 2, PLATE.y + PLATE.h / 2 + (1 - rise) * 130, 0.9 + 0.1 * rise, 0, rise);
    const bless = ease(t, 3.1, 4);
    put(c, blessing, W / 2, 1674 + (1 - bless) * 40, 1, 0, bless);

    for (let i = 0; i < 12; i++) {
      const start = 1.7 + rnd(i, 7) * 4.6;
      const life = (t - start) / 0.8;
      if (life <= 0 || life >= 1) continue;
      const a = rnd(i, 8) * Math.PI * 2;
      star(c, PHOTO.x + Math.cos(a) * 275, PHOTO.y + Math.sin(a) * 250, 14 + 22 * Math.sin(life * Math.PI), Math.sin(life * Math.PI));
    }
    drawPetals(c, t, 12, 20, true); // in front, but never across the face or name
  };
}

/** The temple's own music, cut to the video's length with soft ends. Temple bells if it can't be loaded. */
async function soundtrack(): Promise<AudioBuffer> {
  try {
    const res = await fetch("/donor-video-audio.m4a");
    if (!res.ok) throw new Error("audio");
    const ac = new OfflineAudioContext(1, 48000 * VIDEO_SECONDS, 48000);
    const music = ac.createBufferSource();
    music.buffer = await ac.decodeAudioData(await res.arrayBuffer());
    const vol = ac.createGain();
    vol.gain.setValueAtTime(0, 0);
    vol.gain.linearRampToValueAtTime(1, 0.25);
    vol.gain.setValueAtTime(1, VIDEO_SECONDS - 1.2);
    vol.gain.linearRampToValueAtTime(0, VIDEO_SECONDS - 0.05);
    music.connect(vol).connect(ac.destination);
    music.start(0);
    return await ac.startRendering();
  } catch {
    return bells();
  }
}

async function bells(): Promise<AudioBuffer> {
  const rate = 48000;
  const ac = new OfflineAudioContext(1, rate * VIDEO_SECONDS, rate);
  strike(ac, 0.1, 740, 0.3);
  strike(ac, 1.2, 740, 0.22);
  strike(ac, 2.3, 988, 0.22);
  strike(ac, 4.6, 740, 0.16);
  return ac.startRendering();
}

/** Make the MP4. onProgress gets 0–1. Stop early with the signal. */
export async function makeDonorVideo(d: Donation, o: PosterOptions, onProgress: (p: number) => void, signal: AbortSignal): Promise<Blob> {
  const mb = await import("mediabunny");
  if (!(await mb.canEncodeVideo("avc", { width: OUT_W, height: OUT_H, bitrate: BITRATE }))) throw new VideoUnsupported();
  const draw = await buildScene(d, o);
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
  const sound = (await mb.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 48000, bitrate: 96_000 }).catch(() => false))
    ? new mb.AudioBufferSource({ codec: "aac", bitrate: 96_000 })
    : null;
  if (sound) out.addAudioTrack(sound);

  try {
    await out.start();
    if (sound) {
      await sound.add(await soundtrack());
      sound.close();
    }
    const frames = FPS * VIDEO_SECONDS;
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      draw(ctx, i / FPS);
      await video.add(i / FPS, 1 / FPS);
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
