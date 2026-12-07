"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/** Goes back to the screen the user came from (list, report, dashboard…); falls back to `href`. */
export function BackLink({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      onClick={(e) => {
        if (sessionStorage.getItem("nav-depth") && Number(sessionStorage.getItem("nav-depth")) > 0) {
          e.preventDefault();
          router.back();
        }
      }}
      className="flex items-center gap-1 font-semibold text-maroon-700"
    >
      <ArrowLeft size={18} /> {label}
    </Link>
  );
}
