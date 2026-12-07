"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { loadPayments } from "@/lib/data";
import type { MemberSummary, PaymentDetail } from "@/lib/types";
import { useApp } from "./Providers";
import { ContactButtons, MemberHero, PaymentTimeline } from "./MemberTax";
import { ListSkeleton } from "./ui";

/** Shows every member record linked to the logged-in phone number. */
export function MyTax() {
  const { profile, t } = useApp();
  const [items, setItems] = useState<{ m: MemberSummary; pays: PaymentDetail[] }[] | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await supabase().from("member_summary").select("*").eq("phone", profile.phone).order("ref_number");
    const ms = (data || []) as MemberSummary[];
    const out = await Promise.all(ms.map(async (m) => ({ m, pays: await loadPayments({ memberId: m.id }) })));
    setItems(out);
  }, [profile]);

  useEffect(() => {
    load();
  }, [load]);

  if (!items) return <ListSkeleton rows={3} />;
  if (!items.length)
    return (
      <div className="card p-8 text-center text-amber-900/60">
        🪔 {t("noResults")}
      </div>
    );

  return (
    <div className="space-y-8">
      {items.map(({ m, pays }) => (
        <section key={m.id} className="space-y-4">
          <MemberHero m={m} canChangePhoto onPhotoChanged={load} />
          <ContactButtonsSelf m={m} pays={pays} />
          <h3 className="font-display text-xl font-bold text-maroon-800">{t("paymentHistory")}</h3>
          <PaymentTimeline payments={pays} />
        </section>
      ))}
    </div>
  );
}

function ContactButtonsSelf({ m, pays }: { m: MemberSummary; pays: PaymentDetail[] }) {
  // A member can send the statement to themselves on WhatsApp (handy to share with family).
  return <ContactButtons m={m} payments={pays} />;
}
