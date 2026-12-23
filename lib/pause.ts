/** Owner switches for the request forms. Read at call time, on the server only. */

export const VISITS_PAUSED_MESSAGE = "Visit requests are paused for now. Please message us on WhatsApp.";
export const WHOLESALE_PAUSED_MESSAGE = "Wholesale enquiries are paused for now. Please message us on WhatsApp.";
export const STAY_CLOSED_MESSAGE = "Stay requests are not open yet. Please message us on WhatsApp.";

/** "true" pauses; unset, empty or "false" is open. Anything else pauses too: the owner meant something. */
function isPaused(name: string, value: string | undefined) {
  const text = value?.trim().toLowerCase() ?? "";
  if (text === "" || text === "false") return false;
  if (text !== "true") console.warn(`[PAUSE_SWITCH] ${name} should be "true" or "false". Treating it as "true".`);
  return true;
}

export const visitsPaused = () => isPaused("VISIT_REQUESTS_PAUSED", process.env.VISIT_REQUESTS_PAUSED);

export const wholesalePaused = () => isPaused("WHOLESALE_ENQUIRIES_PAUSED", process.env.WHOLESALE_ENQUIRIES_PAUSED);

/** The other way round: farm stay requests are closed unless this says "true". */
export const farmStayOpen = () => process.env.FARM_STAY_OPEN?.trim().toLowerCase() === "true";
