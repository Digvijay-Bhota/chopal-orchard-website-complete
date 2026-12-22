// Preloaded into the browser-test server only (see playwright.config.ts).
// The server cannot reach the network: Razorpay is answered here and everything else is refused.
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

const fetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const { hostname } = new URL(input?.url ?? input);
  if (hostname !== "localhost" && hostname !== "127.0.0.1") throw new Error("Browser tests may not reach the network");
  return fetch(input, init);
};
