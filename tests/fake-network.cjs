// Preloaded into the browser-test server only (see playwright.config.ts).
// The server cannot reach the network: Razorpay and Resend are answered here and everything else is refused.
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");

/** The payment id picks the answer: pay_<captured|authorized|short>_<key>, for order_fake_<key>. */
const api = http.createServer((request, response) => {
  const [, id, kind, key] = /^\/v1\/payments\/(pay_(captured|authorized|short)_([a-z0-9-]+))$/.exec(request.url) ?? [];
  response.writeHead(id ? 200 : 404, { "Content-Type": "application/json" });
  response.end(
    JSON.stringify(
      id
        ? {
            id,
            order_id: `order_fake_${key}`,
            amount: kind === "short" ? 100 : 60000,
            currency: "INR",
            status: kind === "authorized" ? "authorized" : "captured",
          }
        : { error: { description: "Not faked" } }
    )
  );
});
api.listen(0, "127.0.0.1");
api.unref();

https.request = (options, callback) => {
  if (options?.hostname !== "api.razorpay.com") throw new Error("Browser tests may not reach the network");
  const local = { protocol: "http:", hostname: "127.0.0.1", host: "127.0.0.1", port: api.address().port, agent: false };
  return http.request({ ...options, ...local }, callback);
};

/**
 * Stands in for Resend. Each email posted is written to the outbox file, which the tests read. An email
 * with "fail-once-" anywhere in it is refused the first time it is posted.
 */
const refused = new Set();
function resend(path, init) {
  if (path !== "/emails" || init?.method !== "POST") throw new Error("Not faked");
  const key = new Headers(init.headers).get("idempotency-key");
  const { to, subject, html } = JSON.parse(init.body);
  const refuse = html.includes("fail-once-") && !refused.has(key);
  if (refuse) refused.add(key);
  fs.appendFileSync(process.env.E2E_OUTBOX, `${JSON.stringify({ key, to, subject, html, delivered: !refuse })}\n`);
  return Response.json(
    refuse ? { name: "validation_error", statusCode: 422, message: "Sample refusal" } : { id: "sample-email" },
    { status: refuse ? 422 : 200 }
  );
}

const fetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const { hostname, pathname } = new URL(input?.url ?? input);
  if (hostname === "api.resend.com") return resend(pathname, init);
  if (hostname !== "localhost" && hostname !== "127.0.0.1") throw new Error("Browser tests may not reach the network");
  return fetch(input, init);
};
