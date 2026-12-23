import { useEffect, useState } from "react";

/**
 * Today, for the earliest date in date fields. Set in the browser: the page is built long before.
 * Without a time zone it is the visitor's own today.
 */
export function useToday(timeZone?: string) {
  const [today, setToday] = useState<string>();
  useEffect(() => setToday(new Date().toLocaleDateString("en-CA", { timeZone })), [timeZone]);
  return today;
}
