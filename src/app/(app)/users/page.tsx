"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { KeyRound, Search, ShieldCheck, UserPlus, History } from "lucide-react";
import { useApp } from "@/components/Providers";
import { CallButton } from "@/components/CallButton";
import { Avatar } from "@/components/Avatar";
import { ListSkeleton, Modal, PageHeader, Segmented } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { fetchAll } from "@/lib/data";
import { ROLE_LABEL, type Kulam, type Profile, type Role } from "@/lib/types";
import { makeMatcher } from "@/lib/search";

const ROLE_ORDER: Role[] = ["super", "admin", "collector", "viewer", "member"];

async function callAdmin(body: Record<string, unknown>) {
  const { data: s } = await supabase().auth.getSession();
  const r = await fetch("/api/admin/users", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token}` },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Failed");
  return j;
}

export default function UsersPage() {
  const { t, profile, lang } = useApp();
  const router = useRouter();
  const [tab, setTab] = useState<"users" | "log">("users");
  const [users, setUsers] = useState<Profile[] | null>(null);
  const [kulams, setKulams] = useState<Kulam[]>([]);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<"staff" | "all">("staff");
  const [edit, setEdit] = useState<Profile | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (profile && profile.role !== "super") router.replace("/");
  }, [profile, router]);

  const load = () =>
    fetchAll<Profile>((a, b) => supabase().from("profiles").select("*").order("phone").range(a, b)).then(setUsers);

  useEffect(() => {
    load();
    supabase().from("kulams").select("*").order("sort_order").then(({ data }) => setKulams((data || []) as Kulam[]));
  }, []);

  const list = useMemo(() => {
    const match = makeMatcher(q);
    return (users || [])
      .filter((u) => roleFilter === "all" || u.role !== "member")
      .filter((u) => match(u.phone, u.display_name))
      .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  }, [users, q, roleFilter]);

  const kName = (id: number) => kulams.find((k) => k.id === id)?.name || id;

  return (
    <>
      <PageHeader
        title={t("users")}
        subtitle={users ? `${users.length}` : t("loading")}
        actions={
          <button onClick={() => setAdding(true)} className="btn btn-primary !py-2 text-sm">
            <UserPlus size={16} /> {t("addUser")}
          </button>
        }
      />
      <div className="mb-4 max-w-sm">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "users", label: t("users"), icon: <ShieldCheck size={16} /> },
            { value: "log", label: t("audit"), icon: <History size={16} /> },
          ]}
        />
      </div>

      {tab === "log" ? (
        <AuditLog />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-saffron-600" />
              <input className="input !pl-11" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="sm:w-72">
              <Segmented value={roleFilter} onChange={setRoleFilter} options={[{ value: "staff", label: "Staff" }, { value: "all", label: t("all") }]} />
            </div>
          </div>
          {!users ? (
            <ListSkeleton />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {list.slice(0, 200).map((u, i) => (
                <motion.div
                  key={u.user_id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i, 12) * 0.03 }}
                  className="card flex items-center gap-3 p-4 transition hover:shadow-lg"
                >
                  <button onClick={() => setEdit(u)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <Avatar name={u.display_name || u.phone} path={u.photo_path} size={48} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-maroon-900">{u.display_name || "—"}</div>
                    <div className="text-sm text-amber-900/60">{u.phone}</div>
                    {u.role === "collector" && (
                      <div className="mt-1 truncate text-[11px] text-amber-900/50">{u.kulam_ids.map(kName).join(", ")}</div>
                    )}
                    {u.role === "viewer" && (
                      <div className="mt-1 truncate text-[11px] text-amber-900/50">
                        {u.kulam_ids.length ? u.kulam_ids.map(kName).join(", ") : lang === "ta" ? "அனைத்து குலங்களும்" : "All kulams"}
                      </div>
                    )}
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${ROLE_LABEL[u.role].color}`}>{ROLE_LABEL[u.role][lang]}</span>
                  </button>
                  <CallButton phone={u.phone} name={u.display_name} size={38} />
                </motion.div>
              ))}
            </div>
          )}
        </>
      )}

      <EditUser user={edit} kulams={kulams} onClose={() => setEdit(null)} onSaved={load} />
      <AddUser open={adding} kulams={kulams} onClose={() => setAdding(false)} onSaved={load} />
    </>
  );
}

function RolePicker({ role, setRole, kulamIds, setKulamIds, kulams }: { role: Role; setRole: (r: Role) => void; kulamIds: number[]; setKulamIds: (k: number[]) => void; kulams: Kulam[] }) {
  const { t, lang } = useApp();
  const desc: Record<Role, string> = {
    super: lang === "ta" ? "அனைத்தும்: ரசீது நீக்கம், வரி மாற்றம், பயனர் மேலாண்மை" : "Everything: delete receipts, change tax, manage users",
    admin: lang === "ta" ? "முழு கிராமத்திற்கும் வசூல் செய்யலாம்" : "Collect for the whole village",
    collector: lang === "ta" ? "தேர்ந்தெடுத்த குலங்களுக்கு மட்டும் வசூல்" : "Collect only for selected kulams",
    viewer: lang === "ta" ? "பார்க்க மட்டும் — அனைத்து குலங்களும் அல்லது தேர்ந்தெடுத்தவை" : "View only — all kulams or selected kulams",
    member: lang === "ta" ? "தங்கள் வரி விவரம் மட்டும்" : "Only their own tax details",
  };
  return (
    <div className="space-y-3">
      <label className="label">{t("role")}</label>
      <div className="space-y-2">
        {ROLE_ORDER.map((r) => (
          <button
            type="button"
            key={r}
            onClick={() => setRole(r)}
            className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left ring-2 transition ${role === r ? "bg-saffron-50 ring-saffron-500" : "bg-white ring-amber-100"}`}
          >
            <span className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${role === r ? "border-saffron-600 bg-saffron-500" : "border-amber-300"}`} />
            <span>
              <span className="block font-bold text-maroon-900">{ROLE_LABEL[r][lang]}</span>
              <span className="block text-xs text-amber-900/60">{desc[r]}</span>
            </span>
          </button>
        ))}
      </div>
      {role === "viewer" && (
        <Segmented
          value={kulamIds.length ? "some" : "all"}
          onChange={(v) => setKulamIds(v === "all" ? [] : kulamIds.length ? kulamIds : kulams.slice(0, 1).map((k) => k.id))}
          options={[
            { value: "all", label: lang === "ta" ? "அனைத்து குலங்களும்" : "All kulams" },
            { value: "some", label: lang === "ta" ? "குறிப்பிட்ட குலம்" : "Particular kulam" },
          ]}
        />
      )}
      {(role === "collector" || (role === "viewer" && kulamIds.length > 0)) && (
        <div>
          <label className="label">{t("kulams")}</label>
          <div className="flex flex-wrap gap-2">
            {kulams.map((k) => {
              const on = kulamIds.includes(k.id);
              return (
                <button
                  type="button"
                  key={k.id}
                  onClick={() => { if (on && role === "viewer" && kulamIds.length === 1) return; setKulamIds(on ? kulamIds.filter((x) => x !== k.id) : [...kulamIds, k.id]); }}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${on ? "bg-maroon-600 text-white ring-maroon-600" : "bg-white text-maroon-800 ring-amber-200"}`}
                >
                  {k.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function EditUser({ user, kulams, onClose, onSaved }: { user: Profile | null; kulams: Kulam[]; onClose: () => void; onSaved: () => void }) {
  const { t, toast } = useApp();
  const [role, setRole] = useState<Role>("member");
  const [kulamIds, setKulamIds] = useState<number[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      setRole(user.role);
      setKulamIds(user.kulam_ids || []);
      setName(user.display_name || "");
    }
  }, [user]);

  async function save() {
    if (!user) return;
    setBusy(true);
    try {
      await callAdmin({ action: "set_role", user_id: user.user_id, role, kulam_ids: kulamIds, display_name: name || null });
      toast(t("saved"));
      onSaved();
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!user || !confirm(`${user.phone}: ${t("resetPin")}?`)) return;
    try {
      await callAdmin({ action: "reset_pin", user_id: user.user_id });
      toast(t("saved"));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <Modal open={!!user} onClose={onClose} title={user?.phone}>
      <div className="space-y-4">
        <div>
          <label className="label">{t("name")}</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <RolePicker role={role} setRole={setRole} kulamIds={kulamIds} setKulamIds={setKulamIds} kulams={kulams} />
        <button onClick={save} disabled={busy} className="btn btn-primary w-full">{t("save")}</button>
        <button onClick={reset} className="btn btn-ghost w-full">
          <KeyRound size={16} /> {t("resetPin")}
        </button>
      </div>
    </Modal>
  );
}

function AddUser({ open, kulams, onClose, onSaved }: { open: boolean; kulams: Kulam[]; onClose: () => void; onSaved: () => void }) {
  const { t, toast } = useApp();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("collector");
  const [kulamIds, setKulamIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await callAdmin({ action: "create", phone, display_name: name, role, kulam_ids: kulamIds });
      toast(`${t("saved")} · 1234`);
      setPhone("");
      setName("");
      onSaved();
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t("addUser")}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="label">{t("phone")}</label>
          <input className="input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </div>
        <div>
          <label className="label">{t("name")}</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <RolePicker role={role} setRole={setRole} kulamIds={kulamIds} setKulamIds={setKulamIds} kulams={kulams} />
        <button className="btn btn-primary w-full" disabled={busy}>{t("save")}</button>
      </form>
    </Modal>
  );
}

interface AuditRow {
  id: number;
  table_name: string;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  done_by: string | null;
  done_at: string;
}

function AuditLog() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [who, setWho] = useState<Record<string, string>>({});
  useEffect(() => {
    supabase().from("audit_log").select("*").neq("action", "INSERT").order("done_at", { ascending: false }).limit(100).then(({ data }) => setRows((data || []) as AuditRow[]));
    supabase().from("profiles").select("user_id,display_name,phone").neq("role", "member").then(({ data }) => {
      const m: Record<string, string> = {};
      (data || []).forEach((p) => (m[p.user_id] = p.display_name || p.phone));
      setWho(m);
    });
  }, []);
  if (!rows) return <ListSkeleton />;
  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const d = (r.new_data || r.old_data || {}) as Record<string, unknown>;
        const changed =
          r.action === "UPDATE" && r.old_data && r.new_data
            ? Object.keys(r.new_data).filter((k) => JSON.stringify(r.new_data![k]) !== JSON.stringify(r.old_data![k]))
            : [];
        return (
          <div key={r.id} className="card p-3.5 text-sm">
            <div className="flex items-center justify-between">
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.action === "DELETE" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                {r.action} · {r.table_name}
              </span>
              <span className="text-xs text-amber-900/50">{new Date(r.done_at).toLocaleString("en-IN")}</span>
            </div>
            <div className="mt-1.5 text-maroon-900">
              {String(d.ref_number || d.name || d.receipt_no || d.phone || "")}
              {d.receipt_no ? ` #${d.receipt_no}` : ""}
              {changed.length > 0 && (
                <span className="text-amber-900/70">
                  {" — "}
                  {changed.map((k) => `${k}: ${String(r.old_data![k])} → ${String(r.new_data![k])}`).join(", ")}
                </span>
              )}
            </div>
            <div className="mt-0.5 text-xs text-amber-900/50">by {r.done_by ? who[r.done_by] || r.done_by.slice(0, 8) : "system"}</div>
          </div>
        );
      })}
    </div>
  );
}
