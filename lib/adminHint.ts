/**
 * Notes in this browser that the admin area has been opened here. Without it the site header does not
 * ask who is signed in, so visitors are sent no sign-in cookies. It is a hint only and grants nothing.
 */
const KEY = "chopal.admin";

export function rememberAdmin(used: boolean) {
  try {
    if (used) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // A browser that blocks storage just shows no shortcut.
  }
}

export function adminUsedHere() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
