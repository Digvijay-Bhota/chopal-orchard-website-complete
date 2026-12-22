import { useEffect, useState } from "react";

/** Today, for the earliest date in date fields. Set in the browser: the page is built long before. */
export function useToday() {
  const [today, setToday] = useState<string>();
  useEffect(() => setToday(new Date().toLocaleDateString("en-CA")), []);
  return today;
}
