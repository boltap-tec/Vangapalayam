"use client";

import Link from "next/link";
import { Phone } from "lucide-react";
import { Avatar } from "./Avatar";

/** Round green tap-to-call button. Renders nothing when there is no phone. */
export function CallButton({
  phone,
  name,
  size = 40,
  className = "",
}: {
  phone?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
}) {
  if (!phone) return null;
  return (
    <a
      href={`tel:+91${phone}`}
      onClick={(e) => e.stopPropagation()}
      aria-label={`Call ${name || phone}`}
      title={phone}
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-md shadow-emerald-600/30 transition hover:brightness-110 active:scale-90 ${className}`}
      style={{ width: size, height: size }}
    >
      <Phone size={Math.round(size * 0.48)} strokeWidth={2.4} />
    </a>
  );
}

/**
 * Puts a small call badge on the bottom-right corner of a leading element
 * (avatar or icon), so the phone option sits right next to the person and
 * doesn't take a separate column on narrow phone screens.
 */
export function WithCall({
  phone,
  name,
  size,
  children,
}: {
  phone?: string | null;
  name?: string | null;
  /** size of the leading element in px */
  size: number;
  children: React.ReactNode;
}) {
  const badge = Math.max(26, Math.round(size * 0.52));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {children}
      <CallButton
        phone={phone}
        name={name}
        size={badge}
        className="absolute -bottom-1.5 -right-2 z-[1] ring-2 ring-white"
      />
    </div>
  );
}

/** Profile picture with the call badge on it. `href` makes the picture a link. */
export function AvatarCall({
  name,
  path,
  phone,
  size = 48,
  ring,
  href,
  onClick,
}: {
  name?: string | null;
  path?: string | null;
  phone?: string | null;
  size?: number;
  ring?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const av = <Avatar name={name} path={path} size={size} ring={ring} />;
  return (
    <WithCall phone={phone} name={name} size={size}>
      {href ? (
        <Link href={href} onClick={onClick} aria-label={name || ""} className="block">
          {av}
        </Link>
      ) : (
        av
      )}
    </WithCall>
  );
}
