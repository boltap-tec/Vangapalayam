"use client";

import { useEffect } from "react";
import { useAnimate } from "framer-motion";

/**
 * Shared icon colours and hover animations, used by the sidebar and the home page cards.
 * An AnimIcon plays when its nearest `hoverParent` ancestor is hovered with a mouse or tapped
 * (spread `hoverParent` on that ancestor, or give it a `data-anim-parent` attribute).
 */
export const ANIM = {
  hop: { y: [0, -6, 0, -2, 0] },
  wave: { rotate: [0, -16, 14, -8, 0] },
  flip: { rotateY: [0, 180, 360] },
  slide: { y: [0, -4, 3, 0], rotate: [0, -6, 4, 0] },
  pop: { scale: [1, 1.28, 0.95, 1] },
  grow: { scaleY: [1, 0.55, 1.2, 1] },
  rewind: { rotate: [0, -360] },
  beat: { scale: [1, 1.3, 1, 1.22, 1] },
  tilt: { rotate: [0, -12, 8, 0], x: [0, 2, -1, 0] },
  page: { rotateY: [0, -35, 0], x: [0, -1, 0] },
  shake: { rotate: [0, 10, -10, 8, -6, 0], y: [0, -2, 0] },
  twinkle: { rotate: [0, 25, -20, 0], scale: [1, 1.3, 0.9, 1] },
  bloom: { rotate: [0, 180], scale: [1, 1.2, 1] },
  shout: { rotate: [0, -14, 10, -14, 0], scale: [1, 1.15, 1] },
  unroll: { scaleX: [1, 0.6, 1.1, 1] },
  guard: { y: [0, -3, 0], scale: [1, 1.15, 1] },
  nod: { rotate: [0, 8, -8, 0], y: [0, -2, 0] },
  spin: { rotate: [0, 180], scale: [1, 1.15, 1] },
  swipe: { x: [0, 4, -2, 0], rotate: [0, -8, 0] },
} satisfies Record<string, Record<string, number[]>>;
export type AnimName = keyof typeof ANIM;

/** `c` = bright shade for dark backgrounds, `d` = deeper shade for light backgrounds. */
export const NAV_STYLE: Record<string, { c: string; d: string; a: AnimName }> = {
  "/": { c: "#FDBA74", d: "#EA580C", a: "hop" },
  "/members": { c: "#7DD3FC", d: "#0284C7", a: "wave" },
  "/collect": { c: "#BEF264", d: "#4D7C0F", a: "flip" },
  "/receipts": { c: "#C4B5FD", d: "#7C3AED", a: "slide" },
  "/kulams": { c: "#FCD34D", d: "#B45309", a: "pop" },
  "/reports": { c: "#67E8F9", d: "#0E7490", a: "grow" },
  "/old-tax": { c: "#A5B4FC", d: "#4F46E5", a: "rewind" },
  "/donations": { c: "#F9A8D4", d: "#DB2777", a: "beat" },
  "/questions": { c: "#F0ABFC", d: "#C026D3", a: "tilt" },
  "/contacts": { c: "#5EEAD4", d: "#0F766E", a: "page" },
  "/calendar": { c: "#FCA5A5", d: "#DC2626", a: "shake" },
  "/rasi": { c: "#FDE047", d: "#CA8A04", a: "twinkle" },
  "/life": { c: "#FDA4AF", d: "#E11D48", a: "bloom" },
  "/notices": { c: "#FB923C", d: "#C2410C", a: "shout" },
  "/history": { c: "#D8B4FE", d: "#9333EA", a: "unroll" },
  "/users": { c: "#6EE7B7", d: "#047857", a: "guard" },
  "/settings": { c: "#CBD5E1", d: "#475569", a: "spin" },
  "/me": { c: "#93C5FD", d: "#2563EB", a: "nod" },
};

export const animVariants = (a: AnimName) => ({
  rest: { scale: 1, rotate: 0, rotateY: 0, x: 0, y: 0, scaleX: 1, scaleY: 1 },
  hover: { ...ANIM[a], transition: { duration: 0.7, ease: "easeInOut" as const } },
});
export const iconVariants = (href: string) => animVariants(NAV_STYLE[href]?.a ?? "pop");

/**
 * Props to put on the hoverable parent so its AnimIcons play. The `data-anim-parent`
 * marker is what AnimIcon listens on; the variants only drive the parent's own lift.
 */
export const hoverParent = { initial: "rest", animate: "rest", whileHover: "hover", whileTap: "hover", "data-anim-parent": "" } as const;

/**
 * Just the moving icon, no tile. `anim` overrides the animation picked from `href`.
 * Plays the whole animation once when the nearest `hoverParent` is hovered with a mouse
 * or touched. It is started imperatively (not via variants) so a quick tap on a phone,
 * which ends before the animation does, still lets it play to the end.
 */
export function AnimIcon({ anim, href, children, origin = "center" }: { anim?: AnimName; href?: string; children: React.ReactNode; origin?: string }) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const name: AnimName = anim ?? NAV_STYLE[href ?? ""]?.a ?? "pop";
  useEffect(() => {
    const el = scope.current;
    const parent = el?.closest<HTMLElement>("[data-anim-parent]");
    if (!el || !parent) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let running = false;
    const play = (e: PointerEvent) => {
      if (running || reduce.matches) return;
      if (e.type === "pointerenter" && e.pointerType !== "mouse") return; // touch "enter" fires with the tap
      running = true;
      animate(el, ANIM[name], { duration: 0.7, ease: "easeInOut" }).then(() => (running = false));
    };
    parent.addEventListener("pointerenter", play);
    parent.addEventListener("pointerdown", play);
    return () => {
      parent.removeEventListener("pointerenter", play);
      parent.removeEventListener("pointerdown", play);
    };
  }, [scope, animate, name]);
  return (
    <span ref={scope} style={{ display: "inline-flex", transformOrigin: origin }}>
      {children}
    </span>
  );
}
