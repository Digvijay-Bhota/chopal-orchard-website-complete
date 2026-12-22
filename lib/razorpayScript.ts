/** Razorpay's checkout script, added only where someone can pay. */

const SRC = "https://checkout.razorpay.com/v1/checkout.js";
const GIVE_UP_MS = 15_000;

let loading: Promise<boolean> | null = null;

/** True once `window.Razorpay` can be used. A failed load is forgotten, so the next call tries again. */
export function loadRazorpay(): Promise<boolean> {
  const ready = () => !!(window as any).Razorpay;
  if (ready()) return Promise.resolve(true);

  loading ??= new Promise((resolve) => {
    const script = document.createElement("script");
    const done = () => {
      window.clearTimeout(giveUp);
      if (!ready()) {
        loading = null;
        script.remove();
      }
      resolve(ready());
    };
    const giveUp = window.setTimeout(done, GIVE_UP_MS);
    script.src = SRC;
    script.onload = done;
    script.onerror = done;
    document.body.append(script);
  });
  return loading;
}
