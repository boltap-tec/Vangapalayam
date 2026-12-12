import { supabase } from "./supabase";
import { isApp } from "./data";

/** Short device label for the login history, e.g. "Android app", "Chrome · Windows". */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "Other";
  if (isApp()) return `${os} app`;
  const br = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${br} · ${os}`;
}

const LAST_KEY = "login-log-at";
/** An already signed-in person opening the app is recorded at most this often per device. */
const OPEN_EVERY_MS = 4 * 60 * 60 * 1000;

/**
 * Record a sign-in ("login") or an already signed-in person opening the app ("open")
 * in the login history. Never throws and never blocks the app.
 */
export async function logLogin(kind: "login" | "open") {
  try {
    if (kind === "open") {
      const last = Number(localStorage.getItem(LAST_KEY) || 0);
      if (Date.now() - last < OPEN_EVERY_MS) return;
    }
    localStorage.setItem(LAST_KEY, String(Date.now()));
    const device = deviceLabel();
    const { error } = await supabase().rpc("log_login", { p_device: device, p_kind: kind });
    // Before supabase/login-log-opens.sql is run, only the one-argument version exists.
    if (error) await supabase().rpc("log_login", { p_device: kind === "open" ? `${device} · app opened` : device });
  } catch {
    /* login history must never get in the way */
  }
}
