import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_PIN, phoneToEmail, toSecret } from "./auth-utils";
import type { Role } from "./types";

/** Server-only Supabase client with the service-role key (bypasses RLS). */
export function adminClient(url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY) {
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_URL missing");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function findUserIdByEmail(sb: SupabaseClient, email: string) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) return u.id;
    if (data.users.length < 1000) return null;
  }
  return null;
}

/** Create a login (phone + default PIN) and profile if missing. Returns user id. */
export async function ensureUser(
  sb: SupabaseClient,
  phone: string,
  opts: { display_name?: string | null; role?: Role; kulam_ids?: number[] } = {}
) {
  const { data: existing } = await sb.from("profiles").select("user_id,role").eq("phone", phone).maybeSingle();
  if (existing) {
    if (opts.role && opts.role !== "member" && existing.role !== opts.role) {
      await sb.from("profiles").update({ role: opts.role, kulam_ids: opts.kulam_ids ?? [] }).eq("user_id", existing.user_id);
    }
    return existing.user_id as string;
  }
  const email = phoneToEmail(phone);
  let userId: string | null = null;
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password: toSecret(DEFAULT_PIN),
    email_confirm: true,
    user_metadata: { phone },
  });
  if (error) {
    userId = await findUserIdByEmail(sb, email);
    if (!userId) throw error;
  } else {
    userId = data.user.id;
  }
  const { error: pe } = await sb.from("profiles").upsert({
    user_id: userId,
    phone,
    display_name: opts.display_name ?? null,
    role: opts.role ?? "member",
    kulam_ids: opts.kulam_ids ?? [],
    must_change_password: true,
  });
  if (pe) throw pe;
  return userId;
}
