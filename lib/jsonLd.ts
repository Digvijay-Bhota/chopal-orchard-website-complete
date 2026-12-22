/** For a JSON-LD script tag. Escaping "<" stops database text from closing the tag. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
