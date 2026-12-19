"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { useApp } from "./Providers";

const SIZE = 800; // the saved square, same as saveDonorPhoto
const MAX_ZOOM = 5;

/** zoom 1 = the photo just fills the square; turn = quarter turns; x, y = how far its middle is moved, in saved pixels. */
type View = { zoom: number; turn: number; x: number; y: number };

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** How big the photo is on the square, as the person sees it. */
function shown(img: HTMLCanvasElement, v: View) {
  const k = (SIZE / Math.min(img.width, img.height)) * v.zoom;
  return v.turn % 2 ? { k, w: img.height * k, h: img.width * k } : { k, w: img.width * k, h: img.height * k };
}

/** Keep the square fully covered, so no empty strip can be saved. */
function fitted(img: HTMLCanvasElement, v: View): View {
  const zoom = clamp(v.zoom, 1, MAX_ZOOM);
  const { w, h } = shown(img, { ...v, zoom });
  const mx = Math.max(0, (w - SIZE) / 2);
  const my = Math.max(0, (h - SIZE) / 2);
  return { zoom, turn: v.turn, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) };
}

/** Zoom while the point (px, py), measured from the middle, stays where it is. */
const zoomAt = (img: HTMLCanvasElement, v: View, zoom: number, px = 0, py = 0): View => {
  const to = clamp(zoom, 1, MAX_ZOOM);
  const r = to / v.zoom;
  return fitted(img, { ...v, zoom: to, x: px - (px - v.x) * r, y: py - (py - v.y) * r });
};

/** Tall photos start nearer the top, where the face is. */
const start = (img: HTMLCanvasElement): View => {
  const v = { zoom: 1, turn: 0, x: 0, y: 0 };
  return { ...v, y: (shown(img, v).h - SIZE) * 0.2 };
};

/** Full-screen step after choosing a photo: move, zoom and turn it, then hand back the square. */
export function PhotoAdjust({ file, onCancel, onDone }: { file: File; onCancel: () => void; onDone: (f: File) => void }) {
  const { lang, toast } = useApp();
  const L = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const [img, setImg] = useState<HTMLCanvasElement | null>(null);
  const [view, setView] = useState<View>({ zoom: 1, turn: 0, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const failed = useRef(() => {});
  useEffect(() => {
    failed.current = () => {
      toast(L("இந்தப் படத்தைத் திறக்க முடியவில்லை", "Could not open this photo"), "error");
      onCancel();
    };
  });

  useEffect(() => {
    let gone = false;
    createImageBitmap(file)
      .then((bmp) => {
        // Camera photos are huge; a smaller copy moves smoothly on any phone
        const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(bmp.width * k));
        c.height = Math.max(1, Math.round(bmp.height * k));
        c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close();
        if (gone) return;
        setImg(c);
        setView(start(c));
      })
      .catch(() => !gone && failed.current());
    return () => {
      gone = true;
    };
  }, [file]);

  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c || !img) return;
    const { k } = shown(img, view);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#fff"; // see-through pictures get a white background
    c.fillRect(0, 0, SIZE, SIZE);
    c.imageSmoothingQuality = "high";
    c.translate(SIZE / 2 + view.x, SIZE / 2 + view.y);
    c.rotate((view.turn * Math.PI) / 2);
    c.scale(k, k);
    c.drawImage(img, -img.width / 2, -img.height / 2);
  }, [img, view]);

  /** A point on the screen, in saved pixels from the middle of the square. */
  const at = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width - 0.5) * SIZE, y: ((e.clientY - r.top) / r.height - 0.5) * SIZE };
  };

  function down(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, at(e));
  }
  function move(e: React.PointerEvent) {
    const was = fingers.current.get(e.pointerId);
    if (!was || !img) return;
    const now = at(e);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    if (!other) return setView((v) => fitted(img, { ...v, x: v.x + now.x - was.x, y: v.y + now.y - was.y }));
    // Two fingers: zoom by how far apart they are, and move with the point between them
    const r = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y));
    const mid = { x: (was.x + other.x) / 2, y: (was.y + other.y) / 2 };
    const dx = (now.x - was.x) / 2;
    const dy = (now.y - was.y) / 2;
    setView((v) => {
      const z = zoomAt(img, v, v.zoom * r, mid.x, mid.y);
      return fitted(img, { ...z, x: z.x + dx, y: z.y + dy });
    });
  }
  const up = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId);

  function wheel(e: React.WheelEvent) {
    if (!img) return;
    const p = at(e);
    const by = Math.exp(-e.deltaY / 600);
    setView((v) => zoomAt(img, v, v.zoom * by, p.x, p.y));
  }

  function done() {
    setBusy(true);
    canvas.current!.toBlob(
      (b) => {
        setBusy(false);
        if (b) onDone(new File([b], "photo.jpg", { type: "image/jpeg" }));
        else failed.current();
      },
      "image/jpeg",
      0.94
    );
  }

  const zoomTo = (z: number) => img && setView((v) => zoomAt(img, v, z));
  const round = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-maroon-800 hover:bg-amber-100 disabled:opacity-40";

  // Drawn on the page itself: inside a pop-up it could not cover the screen. A tap outside does not close it, so no work is lost.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={L("படத்தைச் சரிசெய்", "Adjust photo")} onClick={(e) => e.stopPropagation()} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 md:items-center">
      <div className="safe-bottom max-h-[96vh] w-full overflow-y-auto rounded-t-3xl bg-cream p-5 shadow-2xl md:max-w-md md:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold text-maroon-800">{L("படத்தைச் சரிசெய்", "Adjust photo")}</h3>
          <button type="button" onClick={onCancel} className="rounded-full p-2 hover:bg-amber-100" aria-label={L("மூடு", "Close")}><X size={20} /></button>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-[min(22rem,52vh)] overflow-hidden rounded-2xl bg-amber-100">
          <canvas
            ref={canvas}
            width={SIZE}
            height={SIZE}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onWheel={wheel}
            className={`h-full w-full cursor-move touch-none select-none ${img ? "" : "animate-pulse opacity-0"}`}
          />
          {/* The circle that the poster and video show */}
          <div className="pointer-events-none absolute inset-0 rounded-full border-4 border-gold-400" style={{ boxShadow: "0 0 0 400px rgba(0,0,0,.5)" }} />
        </div>
        <p className="mt-3 text-center text-sm text-amber-900/70">{L("முகம் வட்டத்துக்குள் வரும்படி நகர்த்தவும்", "Drag so the face sits inside the circle")}</p>

        <div className="mt-2 flex items-center gap-1">
          <button type="button" disabled={!img || view.zoom <= 1} onClick={() => zoomTo(view.zoom / 1.2)} className={round} aria-label={L("சிறிதாக்கு", "Zoom out")}><ZoomOut size={20} /></button>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={view.zoom}
            disabled={!img}
            onChange={(e) => zoomTo(Number(e.target.value))}
            aria-label={L("பெரிதாக்கு", "Zoom")}
            className="h-11 min-w-0 flex-1 accent-amber-600"
          />
          <button type="button" disabled={!img || view.zoom >= MAX_ZOOM} onClick={() => zoomTo(view.zoom * 1.2)} className={round} aria-label={L("பெரிதாக்கு", "Zoom in")}><ZoomIn size={20} /></button>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-3">
          <button type="button" disabled={!img} onClick={() => img && setView((v) => fitted(img, { ...v, turn: (v.turn + 1) % 4, x: -v.y, y: v.x }))} className="btn btn-ghost text-sm">
            <RotateCw size={18} /> {L("திருப்பு", "Rotate")}
          </button>
          <button type="button" disabled={!img} onClick={() => img && setView(start(img))} className="btn btn-ghost text-sm">
            <RotateCcw size={18} /> {L("மீட்டமை", "Reset")}
          </button>
        </div>
        <button type="button" disabled={!img || busy} onClick={done} className="btn btn-primary mt-3 w-full">
          <Check size={18} /> {L("இந்தப் படம் சரி", "Use this photo")}
        </button>
      </div>
    </div>,
    document.body
  );
}
