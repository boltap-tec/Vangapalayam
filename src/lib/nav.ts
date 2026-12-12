// In-app page history, so a back button knows whether there is an app page to go back
// to (if not, it goes to the home screen instead of leaving the app).
const KEY = "nav-stack";

function read(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "[]") as string[];
  } catch {
    return [];
  }
}

/** Call on every page change. Going back to the previous page pops it; anything else pushes. */
export function trackNav(path: string) {
  const s = read();
  if (s[s.length - 1] === path) return;
  if (s[s.length - 2] === path) s.pop();
  else s.push(path);
  sessionStorage.setItem(KEY, JSON.stringify(s.slice(-50)));
}

/** True when there is an earlier app page to go back to. */
export function canGoBack() {
  return read().length > 1;
}
