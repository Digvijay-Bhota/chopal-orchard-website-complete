import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { visitsPaused, wholesalePaused } from "../lib/pause";
import { submitVisit } from "../lib/visits";
import { submitEnquiry } from "../lib/wholesale";

afterEach(() => {
  delete process.env.VISIT_REQUESTS_PAUSED;
  delete process.env.WHOLESALE_ENQUIRIES_PAUSED;
  mock.restoreAll();
});

test("only unset, empty or false is open; true or anything else pauses", () => {
  const warn = mock.method(console, "warn", () => {});
  const switches = [
    ["VISIT_REQUESTS_PAUSED", visitsPaused],
    ["WHOLESALE_ENQUIRIES_PAUSED", wholesalePaused],
  ] as const;

  for (const [name, paused] of switches) {
    delete process.env[name];
    assert.equal(paused(), false);
    for (const value of ["", "  ", "false", " FALSE "]) {
      process.env[name] = value;
      assert.equal(paused(), false, value);
    }
    for (const value of ["true", " TRUE ", "True"]) {
      process.env[name] = value;
      assert.equal(paused(), true, value);
    }
    assert.equal(warn.mock.callCount(), 0);
    for (const value of ["yes", "1", "no", "off"]) {
      process.env[name] = value;
      assert.equal(paused(), true, value);
    }
    assert.equal(warn.mock.callCount(), 4);
    assert.match(String(warn.mock.calls[0].arguments[0]), new RegExp(name));
    warn.mock.resetCalls();
    delete process.env[name];
  }
});

/** Any use of the database fails the test. */
const untouchable: any = new Proxy({}, { get: (_, key) => assert.fail(`database used: ${String(key)}`) });

const post = (ip: string) =>
  new Request("http://localhost/api", { method: "POST", headers: { "x-real-ip": ip }, body: "{}" });

const forms = [
  {
    name: "VISIT_REQUESTS_PAUSED",
    submit: (request: Request) => submitVisit(untouchable, request),
    message: "Visit requests are paused for now. Please message us on WhatsApp.",
  },
  {
    name: "WHOLESALE_ENQUIRIES_PAUSED",
    submit: (request: Request) => submitEnquiry(untouchable, request),
    message: "Wholesale enquiries are paused for now. Please message us on WhatsApp.",
  },
];

for (const { name, submit, message } of forms) {
  test(`${name} refuses with 503 before the limit, the body or the database`, async () => {
    const ip = randomUUID();
    process.env[name] = "true";
    // More than the limit of 5, none of them counted.
    for (let i = 0; i < 8; i++) {
      const request = post(ip);
      const response = await submit(request);
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(await response.json(), { error: message });
      assert.equal(request.bodyUsed, false);
    }

    delete process.env[name];
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await submit(post(ip))).status);
    assert.deepEqual(statuses, [400, 400, 400, 400, 400, 429]);
  });
}
