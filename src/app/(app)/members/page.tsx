"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Search, UserPlus, CheckCircle2, Hourglass, Ban, History } from "lucide-react";
import { AnimIcon, NAV_STYLE, hoverParent } from "@/components/AnimIcon";

/** Accent colour for a member card, by new-tax payment status. */
const STATUS_COLOUR = { paid: "#059669", partly: "#D97706", unpaid: "#DC2626" } as const;
import { useApp } from "@/components/Providers";
import { useFinanceAccess } from "@/components/FinanceGate";
import { ExportButtons } from "@/components/ExportButtons";
import { AvatarCall } from "@/components/CallButton";
import { Empty, ListSkeleton, Modal, PageHeader, Segmented } from "@/components/ui";
import { exportFile, exportName, type ExportKind, loadDirectory, loadMemberList } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { makeMatcher } from "@/lib/search";
import { rupees } from "@/lib/format";
import { normalizePhone } from "@/lib/auth-utils";
import { scopedKulams } from "@/lib/types";
import { canCollect, isStaff, type DirectoryMember, type Kulam, type MemberSummary } from "@/lib/types";
import { ShowMore } from "@/components/ShowMore";

/** Staff get full rows with tax; members get directory rows (no tax). */
type Row = DirectoryMember & Partial<MemberSummary>;

export default function MembersPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Members />
    </Suspense>
  );
}

const PAGE = 40;

// The last loaded list stays in memory while the app is open, so coming back to this
// page (e.g. from a member's profile) shows it at once; fresh data loads behind it.
const listCache: { key?: string; rows?: Row[]; kulams?: Kulam[] } = {};
type Status = "all" | "partly" | "unpaid" | "paid" | "old";
const STATUSES: Status[] = ["all", "partly", "unpaid", "paid", "old"];

function Members() {
  const { t, profile } = useApp();
  const canSee = useFinanceAccess();
  const sp = useSearchParams();
  const staff = isStaff(profile?.role);
  const cacheKey = `${profile?.user_id}:${profile?.role}:${(profile?.kulam_ids || []).join(",")}`;
  const [members, setMembers] = useState<Row[] | null>(() => (listCache.key === cacheKey ? listCache.rows ?? null : null));
  const [kulams, setKulams] = useState<Kulam[]>(() => listCache.kulams ?? []);
  // Remember filters and scroll so coming back from a profile lands where you were
  const saved = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("members-view") || "{}") as Partial<{ q: string; kulam: number | null; status: Status; limit: number; y: number }>;
    } catch {
      return {};
    }
  }, []);
  const [q, setQ] = useState(saved.q ?? "");
  const [kulam, setKulam] = useState<number | null>(sp.get("kulam") ? Number(sp.get("kulam")) : saved.kulam ?? null);
  // Older saved views may hold a status that no longer exists (e.g. "pending").
  const [status, setStatus] = useState<Status>(saved.status && STATUSES.includes(saved.status) ? saved.status : "all");
  const [limit, setLimit] = useState(saved.limit ?? PAGE);
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    sessionStorage.setItem("members-view", JSON.stringify({ q, kulam, status, limit, y: saved.y ?? 0 }));
  }, [q, kulam, status, limit, saved.y]);
  const rememberScroll = () => sessionStorage.setItem("members-view", JSON.stringify({ q, kulam, status, limit, y: window.scrollY }));
  const restored = useRef(false);
  useEffect(() => {
    if (members && !restored.current) {
      restored.current = true;
      if (saved.y) requestAnimationFrame(() => window.scrollTo(0, saved.y!));
    }
  }, [members, saved.y]);

  // A kulam collector sees tax only for their own kulams (RLS), but contacts for
  // the whole village: merge the directory in as contact-only rows.
  const load = async (): Promise<Row[]> => {
    if (!staff) return loadDirectory();
    if (!scopedKulams(profile)) return loadMemberList();
    const [own, all] = await Promise.all([loadMemberList(), loadDirectory()]);
    const mine = new Set(own.map((m) => m.id));
    return [...own, ...all.filter((d) => !mine.has(d.id))].sort((a, b) =>
      a.ref_number.localeCompare(b.ref_number, undefined, { numeric: true })
    );
  };
  const reload = () =>
    load()
      .then((r) => {
        setFailed(false);
        setMembers(r as Row[]);
        listCache.key = cacheKey;
        listCache.rows = r as Row[];
      })
      .catch(() => {
        setFailed(true);
        setMembers([]);
      });
  useEffect(() => {
    if (!profile) return;
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.role]);
  useEffect(() => {
    supabase()
      .from("kulams")
      .select("*")
      .order("sort_order")
      .then(({ data }) => {
        listCache.kulams = (data || []) as Kulam[];
        setKulams(listCache.kulams);
      });
  }, []);

  const list = useMemo(() => {
    if (!members) return [];
    const match = makeMatcher(q);
    // Payment filters are staff-only. A filter remembered from a staff session
    // on the same browser must not hide everyone from a member/viewer.
    const status_ = staff ? status : "all";
    return members.filter((m) => {
      if (m.active === false) return false;
      if (kulam && m.kulam_id !== kulam) return false;
      if (status_ === "partly" && !(Number(m.new_pending) > 0 && Number(m.new_paid) > 0)) return false;
      if (status_ === "unpaid" && !(Number(m.new_pending) > 0 && !(Number(m.new_paid) > 0))) return false;
      if (status_ === "paid" && !(Number(m.new_pending) <= 0)) return false;
      if (status_ === "old" && !(Number(m.old_pending) > 0)) return false;
      return match(m.name, m.ref_number, m.ref_name, m.phone);
    });
  }, [members, q, kulam, status, staff]);

  const visibleKulams = kulams.filter((k) => members?.some((m) => m.kulam_id === k.id));

  // Tax amounts go into the export only for people who handle money.
  // Viewers and members get a plain contact list.
  const withAmounts = canCollect(profile?.role);

  /** Kulam-wise export of the current list: one section (PDF) / sheet (Excel) per kulam. */
  function doExport(kind: ExportKind) {
    const order = new Map(kulams.map((k, i) => [k.id, i]));
    const groups = new Map<number, { name: string; rows: Record<string, unknown>[] }>();
    [...list]
      .sort((a, b) => (order.get(a.kulam_id) ?? 999) - (order.get(b.kulam_id) ?? 999) || a.ref_number.localeCompare(b.ref_number, undefined, { numeric: true }))
      .forEach((m) => {
        const g = groups.get(m.kulam_id) || { name: m.kulam_name, rows: [] };
        const row: Record<string, unknown> = { Ref_Number: m.ref_number, Name: m.name, Ref_Name: m.ref_name, Mobile: m.phone };
        if (withAmounts) {
          const has = m.new_tax !== undefined;
          Object.assign(row, {
            New_Tax: has ? Number(m.new_tax) : null,
            New_Paid: has ? Number(m.new_paid) : null,
            New_Pending: has ? Number(m.new_pending) : null,
            Old_Tax: has ? Number(m.old_tax) : null,
            Old_Paid: has ? Number(m.old_paid) : null,
            Old_Pending: has ? Number(m.old_pending) : null,
          });
        }
        g.rows.push(row);
        groups.set(m.kulam_id, g);
      });
    const sheets: Record<string, Record<string, unknown>[]> = {};
    groups.forEach((g) => {
      // Excel sheet names: max 31 chars, no : \ / ? * [ ]
      let key = g.name.replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31) || "Kulam";
      while (sheets[key]) key = key.slice(0, 28) + " " + Object.keys(sheets).length;
      sheets[key] = g.rows;
    });
    const kulamName = kulam ? kulams.find((k) => k.id === kulam)?.name : null;
    const nature = !withAmounts
      ? "contacts"
      : ({ all: "members", paid: "fully-paid", partly: "partly-paid", unpaid: "not-paid", old: "old-tax-pending" } as const)[status];
    return exportFile(kind, exportName(kulamName, nature), sheets, `${t("members")} · ${kulamName || t("kulamWise")}`);
  }

  return (
    <>
      <PageHeader
        title={t("members")}
        subtitle={members ? `${list.length} / ${members.length}` : t("loading")}
        actions={
          <>
            {canSee && <ExportButtons onExport={doExport} />}
            {(profile?.role === "super" || profile?.role === "admin") && (
              <motion.button {...hoverParent} onClick={() => setAdding(true)} className="btn btn-primary !py-2 text-sm">
                <AnimIcon href="/members"><UserPlus size={16} /></AnimIcon> {t("addMember")}
              </motion.button>
            )}
          </>
        }
      />

      <div className="mb-4 space-y-2.5 md:space-y-3">
        <div className="relative">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
          <input className="input !pl-11" placeholder={t("search")} value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
        </div>
        <div className="flex flex-wrap gap-1.5 md:gap-2">
          <Chip active={kulam === null} onClick={() => setKulam(null)}>{t("allKulams")}</Chip>
          {visibleKulams.map((k) => (
            <Chip key={k.id} active={kulam === k.id} onClick={() => { setKulam(k.id); setLimit(PAGE); }}>
              {k.name}
            </Chip>
          ))}
        </div>
        {staff && <Segmented
          value={status}
          onChange={(v) => { setStatus(v); setLimit(PAGE); }}
          options={[
            { value: "all", label: t("all") },
            { value: "paid", label: "✅ " + t("fullyPaid") },
            { value: "partly", label: "⏳ " + t("partPaid") },
            { value: "unpaid", label: "⛔ " + t("notPaid") },
            { value: "old", label: "🕰️ " + t("oldTax") },
          ]}
        />}
      </div>

      {!members ? (
        <ListSkeleton />
      ) : list.length === 0 ? (
        <Empty text={failed ? t("loadFailed") : t("noResults")} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.slice(0, limit).map((m, i) => {
            const st = Number(m.new_pending) <= 0 ? "paid" : Number(m.new_paid) > 0 ? "partly" : "unpaid";
            const accent = staff && m.new_tax !== undefined ? STATUS_COLOUR[st] : NAV_STYLE["/members"].d;
            return (
            <motion.div key={m.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.025 }} className="card relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
              <span aria-hidden className="absolute inset-y-0 left-0 w-1.5" style={{ background: `linear-gradient(180deg, ${accent}, ${accent}66)` }} />
              <motion.div {...hoverParent} className="flex items-center gap-3 p-3.5 pl-4" style={{ perspective: 200 }}>
              <AvatarCall name={m.name} path={m.photo_path} phone={m.phone} size={54} href={`/members/${m.id}`} onClick={rememberScroll} />
              <Link href={`/members/${m.id}`} onClick={rememberScroll} className="flex min-w-0 flex-1 items-center gap-3 pl-1">
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 font-bold leading-snug text-maroon-900">{m.name}</div>
                  <div className="truncate text-xs text-amber-900/55">
                    {m.ref_number}{m.ref_name ? ` · ${m.ref_name}` : ""} · {m.kulam_name}
                  </div>
                  {staff && m.new_tax !== undefined && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {Number(m.new_pending) <= 0 ? (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                          <AnimIcon anim="pop"><CheckCircle2 size={12} /></AnimIcon> {t("fullyPaid")}
                        </span>
                      ) : Number(m.new_paid) > 0 ? (
                        <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-300">
                          <AnimIcon anim="bloom"><Hourglass size={12} /></AnimIcon> {t("partPaid")}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-600 ring-1 ring-red-200">
                          <AnimIcon anim="shake"><Ban size={12} /></AnimIcon> {t("notPaid")}
                        </span>
                      )}
                      {Number(m.new_pending) > 0 && (
                        <span className="whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-red-600 ring-1 ring-red-200">
                          {t("pending")} {rupees(m.new_pending)}
                        </span>
                      )}
                      {Number(m.old_tax) > 0 && (
                        <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${Number(m.old_pending) > 0 ? "bg-amber-50 text-amber-800 ring-amber-300" : "bg-emerald-50 text-emerald-700 ring-emerald-200"}`}>
                          <AnimIcon href="/old-tax"><History size={12} /></AnimIcon> {t("oldTax")}: {Number(m.old_pending) <= 0 ? t("fullyPaid") : `${t("pending")} ${rupees(m.old_pending)}`}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </Link>
              </motion.div>
            </motion.div>
            );
          })}
        </div>
      )}
      {list.length > limit && (
        <ShowMore shown={limit} total={list.length} step={PAGE} onShow={setLimit} />
      )}

      <AddMember open={adding} onClose={() => setAdding(false)} kulams={kulams} members={(members || []) as MemberSummary[]} onSaved={reload} />
    </>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition md:px-4 md:py-2 md:text-sm ${
        active ? "bg-maroon-600 text-white shadow-md shadow-maroon-600/30" : "bg-white text-maroon-800 ring-1 ring-amber-200"
      }`}
    >
      {children}
    </button>
  );
}

function AddMember({
  open,
  onClose,
  kulams,
  members,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  kulams: Kulam[];
  members: MemberSummary[];
  onSaved: () => void;
}) {
  const { t, toast, profile } = useApp();
  const [kulamId, setKulamId] = useState<number | "">("");
  const [name, setName] = useState("");
  const [refName, setRefName] = useState("");
  const [phone, setPhone] = useState("");
  const [newTax, setNewTax] = useState("60000");
  const [busy, setBusy] = useState(false);

  const nextRef = useMemo(() => {
    const k = kulams.find((x) => x.id === kulamId);
    if (!k) return "";
    const nums = members.filter((m) => m.ref_number.startsWith(k.code)).map((m) => Number(m.ref_number.slice(k.code.length)) || 0);
    return `${k.code}${String(Math.max(0, ...nums) + 1).padStart(3, "0")}`;
  }, [kulamId, kulams, members]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!kulamId || !name.trim()) return;
    const p = phone ? normalizePhone(phone) : null;
    if (phone && !p) return toast("Mobile number?", "error");
    setBusy(true);
    const { error } = await supabase().from("members").insert({
      ref_number: nextRef,
      name: name.trim(),
      ref_name: refName.trim() || null,
      kulam_id: kulamId,
      phone: p,
      new_tax: profile?.role === "super" ? Number(newTax) || 0 : 0,
    });
    if (!error && p) {
      // create a login for this phone (no-op if it already exists)
      const { data: s } = await supabase().auth.getSession();
      await fetch("/api/admin/users", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token}` },
        body: JSON.stringify({ action: "ensure", phone: p, display_name: name.trim() }),
      }).catch(() => null);
    }
    setBusy(false);
    if (error) return toast(error.message, "error");
    toast(`${t("saved")} · ${nextRef}`);
    setName(""); setRefName(""); setPhone("");
    onSaved();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={t("addMember")}>
      <form onSubmit={save} className="space-y-3">
        <div>
          <label className="label">{t("kulam")}</label>
          <select className="input" value={kulamId} onChange={(e) => setKulamId(Number(e.target.value) || "")} required>
            <option value="">—</option>
            {kulams.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
          {nextRef && <p className="mt-1 text-sm font-semibold text-saffron-600">{t("refNumber")}: {nextRef}</p>}
        </div>
        <div>
          <label className="label">{t("name")}</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className="label">{t("refName")}</label>
          <input className="input" value={refName} onChange={(e) => setRefName(e.target.value)} />
        </div>
        <div>
          <label className="label">{t("phone")}</label>
          <input className="input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        {profile?.role === "super" && (
          <div>
            <label className="label">{t("newTax")}</label>
            <input className="input" inputMode="numeric" value={newTax} onChange={(e) => setNewTax(e.target.value)} />
          </div>
        )}
        <button className="btn btn-primary w-full" disabled={busy}>{t("save")}</button>
      </form>
    </Modal>
  );
}
