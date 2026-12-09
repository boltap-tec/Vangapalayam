"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { rupees } from "@/lib/format";

/** Categorical slots 1–3 of the validated reference palette (pass all-pairs CVD checks). */
export const MODE_COLORS: Record<string, string> = {
  Cash: "#257de0",
  Account: "#f47230",
  UPI: "#00b894",
};

/** Status colours — always shown with an icon + label, never colour alone. */
export const STATUS_COLORS = { good: "#008a17", warning: "#f2a600", critical: "#ec4647" };

export function short(n: number) {
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${(n / 1e7).toFixed(a >= 1e8 ? 0 : 1)}Cr`;
  if (a >= 1e5) return `₹${(n / 1e5).toFixed(a >= 1e6 ? 0 : 1)}L`;
  if (a >= 1e3) return `₹${Math.round(n / 1e3)}K`;
  return `₹${Math.round(n)}`;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-amber-900/80">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
          {i.value && <b className="text-maroon-900">{i.value}</b>}
        </span>
      ))}
    </div>
  );
}

/** Vertical stacked bars (one per period), hover tooltip, recessive grid. */
export function StackedBars({
  data,
  keys,
  height = 220,
}: {
  data: { label: string; parts: Record<string, number> }[];
  keys: string[];
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = data.map((d) => keys.reduce((a, k) => a + (d.parts[k] || 0), 0));
  const max = niceMax(Math.max(0, ...totals));
  const W = Math.max(320, data.length * 44);
  const H = height;
  const padL = 46, padB = 26, padT = 8;
  const plotH = H - padB - padT;
  const slot = (W - padL) / Math.max(1, data.length);
  const bw = Math.min(30, slot * 0.62);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <div className="relative">
      <div className="overflow-x-auto no-scrollbar">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[320px]" style={{ height: H }} role="img">
          {ticks.map((t) => {
            const y = padT + plotH - (t / max) * plotH;
            return (
              <g key={t}>
                <line x1={padL} x2={W} y1={y} y2={y} stroke="#ead9c4" strokeWidth={1} strokeDasharray={t === 0 ? "" : "3 4"} />
                <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#8a6a50">{short(t)}</text>
              </g>
            );
          })}
          {data.map((d, i) => {
            const x = padL + i * slot + (slot - bw) / 2;
            let y = padT + plotH;
            const segs = keys.filter((k) => (d.parts[k] || 0) > 0);
            return (
              <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)}>
                <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill={hover === i ? "rgba(201,154,46,0.08)" : "transparent"} />
                {segs.map((k, si) => {
                  const h = ((d.parts[k] || 0) / max) * plotH;
                  const gap = si > 0 ? 2 : 0;
                  y -= h;
                  const top = si === segs.length - 1;
                  return (
                    <motion.rect
                      key={k}
                      x={x}
                      width={bw}
                      initial={{ y: padT + plotH, height: 0 }}
                      animate={{ y: y + gap, height: Math.max(0, h - gap) }}
                      transition={{ duration: 0.7, delay: i * 0.03 }}
                      rx={top ? 4 : 0}
                      fill={MODE_COLORS[k] || "#999"}
                    />
                  );
                })}
                <text x={padL + i * slot + slot / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#8a6a50">{d.label}</text>
              </g>
            );
          })}
        </svg>
      </div>
      {hover !== null && data[hover] && (
        <div className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2 rounded-xl bg-maroon-900/95 px-3 py-2 text-xs text-white shadow-xl">
          <div className="mb-1 font-bold">{data[hover].label} · {rupees(totals[hover])}</div>
          {keys.map((k) => (
            <div key={k} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-sm" style={{ background: MODE_COLORS[k] }} />
              {k}: {rupees(data[hover].parts[k] || 0)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** One horizontal 100% bar split into status segments, with legend + counts. */
export function SegmentBar({ segments }: { segments: { label: string; value: number; color: string; icon: string; sub?: string }[] }) {
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  return (
    <div>
      <div className="flex h-5 w-full gap-[2px] overflow-hidden rounded-full">
        {segments.filter((s) => s.value > 0).map((s) => (
          <motion.div
            key={s.label}
            title={`${s.label}: ${s.value}`}
            initial={{ width: 0 }}
            animate={{ width: `${(s.value / total) * 100}%` }}
            transition={{ duration: 0.8 }}
            style={{ background: s.color }}
          />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
        {segments.map((s) => (
          <div key={s.label} className="rounded-2xl bg-white p-2 ring-1 ring-amber-100 sm:p-3">
            <div className="flex items-start gap-1 text-[11px] font-semibold leading-tight text-amber-900/75 sm:text-xs">
              <span>{s.icon}</span> {s.label}
            </div>
            <div className="font-display text-xl font-extrabold text-maroon-900 sm:text-2xl">{s.value}</div>
            <div className="text-[11px] text-amber-900/55">{Math.round((s.value / total) * 100)}%{s.sub ? ` · ${s.sub}` : ""}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Ranked horizontal bars (single hue = magnitude). */
export function RankBars({
  items,
  format = (v: number) => `${v}%`,
  max: maxIn,
}: {
  items: { label: string; value: number; sub?: string }[];
  format?: (v: number) => string;
  max?: number;
}) {
  const max = maxIn ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((it, i) => (
        <li key={it.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,13rem)_1fr_auto]">
          <span className="truncate font-semibold text-maroon-900" title={it.label}>{it.label}</span>
          <div className="h-3 overflow-hidden rounded-full bg-amber-100/70">
            <motion.div
              className="h-full rounded-full"
              style={{ background: "linear-gradient(90deg,#17694f,#0f4d3a)" }}
              initial={{ width: 0 }}
              animate={{ width: `${(it.value / max) * 100}%` }}
              transition={{ duration: 0.8, delay: i * 0.03 }}
            />
          </div>
          <span className="min-w-[4.5rem] text-right font-bold text-maroon-800">
            {format(it.value)}
            {it.sub && <span className="block text-[10px] font-normal text-amber-900/55">{it.sub}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
