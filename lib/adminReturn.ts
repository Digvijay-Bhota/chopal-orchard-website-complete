/**
 * Where to go after an admin signs in: the admin page they were on their way to, or the dashboard.
 * The address comes from the URL, so anything outside the admin area is ignored.
 */
export function adminReturnPath(wanted: string | null) {
  const home = "/admin/dashboard";
  if (!wanted) return home;
  const base = "http://site.invalid";
  try {
    const url = new URL(wanted, base);
    const inside = url.origin === base && url.pathname.startsWith("/admin/") && url.pathname !== "/admin/login";
    return inside ? url.pathname + url.search : home;
  } catch {
    return home;
  }
}
