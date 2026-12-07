"use client";

import { useState } from "react";
import { photoUrl } from "@/lib/supabase";
import { initials } from "@/lib/format";

const PALETTE = [
  "from-saffron-400 to-maroon-600",
  "from-gold-400 to-saffron-600",
  "from-emerald-400 to-maroon-700",
  "from-amber-300 to-saffron-600",
  "from-teal-400 to-maroon-800",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function Avatar({
  name,
  path,
  size = 48,
  ring = true,
  version,
}: {
  name?: string | null;
  path?: string | null;
  size?: number;
  ring?: boolean;
  version?: string | number | null;
}) {
  const [broken, setBroken] = useState(false);
  const url = photoUrl(path, version);
  const grad = PALETTE[hash(name || "x") % PALETTE.length];
  const inner = size - (ring ? Math.max(4, size * 0.08) : 0);

  return (
    <div
      className={`relative shrink-0 rounded-full ${ring ? "bg-gradient-to-br from-gold-300 via-saffron-500 to-maroon-600 p-[3px] shadow-md" : ""}`}
      style={{ width: size, height: size }}
    >
      <div className="h-full w-full overflow-hidden rounded-full bg-white p-[2px]">
        {url && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={name || ""}
            onError={() => setBroken(true)}
            className="h-full w-full rounded-full object-cover"
            loading="lazy"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${grad} font-bold text-white`}
            style={{ fontSize: inner * 0.36 }}
          >
            {initials(name)}
          </div>
        )}
      </div>
    </div>
  );
}
