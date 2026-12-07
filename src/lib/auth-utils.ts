// Login uses the phone number as the username. Supabase needs an email and a
// password of 6+ characters, so both are derived here. Users only ever see
// their phone number and PIN/password.

export const LOGIN_DOMAIN = "members.vangapalayam.app";

export function normalizePhone(raw: string | number | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  let digits = String(raw).replace(/\.0+$/, "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function phoneToEmail(phone: string) {
  return `${phone}@${LOGIN_DOMAIN}`;
}

export function toSecret(pin: string) {
  return `vgp-${pin}`;
}

export const DEFAULT_PIN = "1234";
