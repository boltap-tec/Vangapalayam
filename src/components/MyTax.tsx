"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { loadPayments } from "@/lib/data";
import type { MemberSummary, PaymentDetail } from "@/lib/types";
import { useApp } from "./Providers";
import { ContactButtons, MemberHero, TaxLedgers } from "./MemberTax";
import { ListSkeleton } from "./ui";

/** Shows every member record linked to the logged-in phone number. */
export function MyTax() {
  const { profile, t } = useApp();
  const [items, setItems] = useState<{ m: MemberSummary; pays: PaymentDetail[]; olds: PaymentDetail[] }[] | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await supabase().from("member_summary").select("*").eq("phone", profile.phone).order("ref_number");
    const ms = (data || []) as MemberSummary[];
    const out = await Promise.all(
      ms.map(async (m) => {
        const [pays, olds] = await Promise.all([
          loadPayments({ memberId: m.id }),
          Number(m.old_tax) > 0 ? loadPayments({ memberId: m.id }, "old") : Promise.resolve([] as PaymentDetail[]),
        ]);
        return { m, pays, olds };
      })
    );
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
      {items.map(({ m, pays, olds }) => (
        <section key={m.id} className="space-y-4">
          <MemberHero m={m} canChangePhoto onPhotoChanged={load} />
          <ContactButtons m={m} payments={pays} oldPayments={olds} />
          <TaxLedgers m={m} news={pays} olds={olds} />
        </section>
      ))}
    </div>
  );
}

