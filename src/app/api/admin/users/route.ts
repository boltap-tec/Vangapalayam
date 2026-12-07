import { NextResponse } from "next/server";
import { adminClient, ensureUser } from "@/lib/admin";
import { DEFAULT_PIN, normalizePhone, toSecret } from "@/lib/auth-utils";
import type { Role } from "@/lib/types";

const ROLES: Role[] = ["super", "admin", "collector", "viewer", "member"];

export async function POST(req: Request) {
  let sb;
  try {
    sb = adminClient();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }

  // Identify the caller from their access token
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: who } = await sb.auth.getUser(token);
  if (!who.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data: me } = await sb.from("profiles").select("role").eq("user_id", who.user.id).maybeSingle();
  const myRole = me?.role as Role | undefined;

  const body = await req.json().catch(() => ({}));
  const action = body.action as string;

  try {
    if (action === "ensure") {
      if (myRole !== "super" && myRole !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const phone = normalizePhone(body.phone);
      if (!phone) return NextResponse.json({ error: "Invalid phone" }, { status: 400 });
      const id = await ensureUser(sb, phone, { display_name: body.display_name });
      return NextResponse.json({ ok: true, user_id: id });
    }

    if (myRole !== "super") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    if (action === "create") {
      const phone = normalizePhone(body.phone);
      if (!phone) return NextResponse.json({ error: "Invalid phone" }, { status: 400 });
      const role = ROLES.includes(body.role) ? (body.role as Role) : "member";
      const id = await ensureUser(sb, phone, { display_name: body.display_name, role, kulam_ids: body.kulam_ids || [] });
      await sb.from("profiles").update({ role, kulam_ids: body.kulam_ids || [], display_name: body.display_name || null }).eq("user_id", id);
      return NextResponse.json({ ok: true, user_id: id });
    }

    if (action === "set_role") {
      const role = body.role as Role;
      if (!ROLES.includes(role)) return NextResponse.json({ error: "Bad role" }, { status: 400 });
      if (body.user_id === who.user.id && role !== "super")
        return NextResponse.json({ error: "You cannot remove your own super access" }, { status: 400 });
      const { error } = await sb
        .from("profiles")
        .update({ role, kulam_ids: Array.isArray(body.kulam_ids) ? body.kulam_ids.map(Number) : [], display_name: body.display_name ?? undefined })
        .eq("user_id", body.user_id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_pin") {
      const { error } = await sb.auth.admin.updateUserById(body.user_id, { password: toSecret(DEFAULT_PIN) });
      if (error) throw error;
      await sb.from("profiles").update({ must_change_password: true }).eq("user_id", body.user_id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
