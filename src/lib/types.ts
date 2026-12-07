export type Role = "super" | "admin" | "collector" | "viewer" | "member";

export interface Profile {
  user_id: string;
  phone: string;
  display_name: string | null;
  role: Role;
  kulam_ids: number[];
  photo_path: string | null;
  must_change_password: boolean;
}

export interface Kulam {
  id: number;
  name: string;
  code: string;
  sort_order: number;
}

export interface KulamSummary extends Kulam {
  members: number;
  old_tax: number;
  new_tax: number;
  paid_tax: number;
  pending_tax: number;
  old_paid: number;
  new_paid: number;
  old_pending: number;
  new_pending: number;
}

export interface MemberSummary {
  id: string;
  ref_number: string;
  name: string;
  ref_name: string | null;
  kulam_id: number;
  kulam_name: string;
  kulam_code: string;
  phone: string | null;
  photo_path: string | null;
  old_tax: number;
  new_tax: number;
  paid_tax: number;
  pending_tax: number;
  payment_count: number;
  old_paid: number;
  new_paid: number;
  old_pending: number;
  new_pending: number;
  last_paid_on: string | null;
  remarks: string | null;
  active: boolean;
}

/** Public directory row: no tax fields. */
export interface DirectoryMember {
  id: string;
  ref_number: string;
  name: string;
  ref_name: string | null;
  kulam_id: number;
  kulam_name: string;
  phone: string | null;
  photo_path: string | null;
}

export interface PaymentDetail {
  id: string;
  receipt_no: number;
  member_id: string;
  paid_on: string;
  amount: number;
  mode: "Cash" | "Account" | "UPI";
  remarks: string | null;
  ref_number: string;
  member_name: string;
  ref_name: string | null;
  member_phone: string | null;
  kulam_id: number;
  kulam_name: string;
  collector_name: string | null;
  created_at: string;
}

export interface Donation {
  id: string;
  receipt_no: number;
  name: string;
  phone: string | null;
  paid_on: string;
  amount: number;
  mode: "Cash" | "Account" | "UPI";
  remarks: string | null;
  collector_label: string | null;
}

export const ROLE_LABEL: Record<Role, { ta: string; en: string; color: string }> = {
  super: { ta: "தலைமை நிர்வாகி", en: "Super Admin", color: "bg-maroon-600 text-white" },
  admin: { ta: "முழு வசூலாளர்", en: "Collector (All)", color: "bg-saffron-500 text-white" },
  collector: { ta: "குல வசூலாளர்", en: "Collector (Kulam)", color: "bg-gold-400 text-maroon-900" },
  viewer: { ta: "பார்வையாளர்", en: "Viewer", color: "bg-sky-100 text-sky-800" },
  member: { ta: "உறுப்பினர்", en: "Member", color: "bg-emerald-100 text-emerald-800" },
};

export const canCollect = (r?: Role) => r === "super" || r === "admin" || r === "collector";
export const isStaff = (r?: Role) => r === "super" || r === "admin" || r === "collector" || r === "viewer";

/** Kulam ids a user is limited to, or null when they see the whole village.
 *  Collectors are always limited; a viewer is limited only when kulams are set. */
export const scopedKulams = (p?: { role: Role; kulam_ids?: number[] | null } | null): number[] | null =>
  !p ? null : p.role === "collector" || (p.role === "viewer" && (p.kulam_ids?.length ?? 0) > 0) ? p.kulam_ids || [] : null;
