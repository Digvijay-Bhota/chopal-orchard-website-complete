/**
 * The address analytics may record, or null for none. Order links and admin
 * searches carry private details, so only public paths are kept.
 */
export function analyticsUrl(address: string) {
  const { origin, pathname } = new URL(address);
  return /^\/admin(\/|$)/.test(pathname) ? null : origin + pathname;
}
