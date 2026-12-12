"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { canGoBack } from "@/lib/nav";

/** Goes back to the screen the user came from (list, report, dashboard…); falls back to `href`. */
export function BackLink({ href, label, className = "" }: { href: string; label: string; className?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      onClick={(e) => {
        if (canGoBack()) {
          e.preventDefault();
          router.back();
        }
      }}
      className={`inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-sm font-semibold text-maroon-700 shadow-sm ring-1 ring-amber-200 active:scale-95 ${className}`}
    >
      <ArrowLeft size={18} /> {label}
    </Link>
  );
}
