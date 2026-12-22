/** What a buyer writes, and its limits. Used by the form and again by the server. */

export const TITLE_MAX = 80;
export const BODY_MIN = 10;
export const BODY_MAX = 1000;

/** Trims, and removes control characters except new lines. */
export const cleanText = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, "")
    .trim();

export const cleanTitle = (title: string) => cleanText(title.replace(/[\r\n]+/g, " "));

export type ReviewErrors = { rating?: string; title?: string; body?: string };

export function reviewErrors(rating: unknown, title: string, body: string): ReviewErrors {
  const length = cleanText(body).length;
  return {
    ...(!(Number.isInteger(rating) && Number(rating) >= 1 && Number(rating) <= 5) && { rating: "Choose a rating from 1 to 5." }),
    ...(cleanTitle(title).length > TITLE_MAX && { title: `Keep the title to ${TITLE_MAX} characters.` }),
    ...((length < BODY_MIN || length > BODY_MAX) && { body: `Write ${BODY_MIN} to ${BODY_MAX} characters.` }),
  };
}
