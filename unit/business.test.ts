import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ContactPage from "../app/contact/page";
import SiteFooter from "../components/SiteFooter";
import { businessDetails, businessLines, gstinCheckCharacter } from "../lib/business";

// Made-up values in the right format.
const VALUES = {
  BUSINESS_LEGAL_NAME: "Sample Legal Name",
  FSSAI_NUMBER: "12345678901234",
  GSTIN: "02ABCDE1234F1ZC",
  GRIEVANCE_NAME: "Sample Officer",
  GRIEVANCE_EMAIL: "grievance@example.test",
  GRIEVANCE_PHONE: "+91 90000 00000",
};
const NAMES = Object.keys(VALUES);

const clear = () => NAMES.forEach((name) => delete process.env[name]);
let warnings: string[] = [];
beforeEach(() => {
  clear();
  warnings = [];
  mock.method(console, "warn", (text: string) => warnings.push(text));
});
afterEach(() => {
  clear();
  mock.restoreAll();
});

const with_ = (values: Record<string, string>) => {
  clear();
  Object.assign(process.env, values);
  return businessDetails();
};

const contact = () => renderToStaticMarkup(createElement(ContactPage));
const footer = () => renderToStaticMarkup(createElement(SiteFooter, { business: businessLines(businessDetails()) }));

test("nothing is shown when nothing is set, or when all are empty", () => {
  for (const values of [{}, Object.fromEntries(NAMES.map((name) => [name, "  "]))] as Record<string, string>[]) {
    const details = with_(values);
    assert.deepEqual(businessLines(details), []);
    assert.equal(details.grievance, undefined);
    for (const html of [contact(), footer()]) {
      assert.doesNotMatch(html, /Legal name|FSSAI|GSTIN|Grievance|Business details|coming soon/i);
    }
    // No empty list in the footer, so no gap.
    assert.equal(renderToStaticMarkup(createElement(SiteFooter)), footer());
    assert.doesNotMatch(footer(), /mt-8/);
  }
  assert.deepEqual(warnings, []);
});

test("set values are trimmed and shown; the grievance contact only on the contact page", () => {
  Object.assign(process.env, VALUES, { BUSINESS_LEGAL_NAME: "  Sample Legal Name  ", FSSAI_NUMBER: " 1234 5678 901234 " });
  for (const html of [contact(), footer()]) {
    assert.match(html, /Legal name: Sample Legal Name</);
    assert.match(html, /FSSAI number: 12345678901234</);
    assert.match(html, /GSTIN: 02ABCDE1234F1ZC</);
  }
  assert.match(contact(), /Grievance contact/);
  assert.match(contact(), /Sample Officer/);
  assert.match(contact(), /href="mailto:grievance@example\.test"/);
  assert.match(contact(), /href="tel:\+919000000000"/);
  assert.doesNotMatch(footer(), /Sample Officer|grievance@example/);
  assert.deepEqual(warnings, []);
});

test("one value alone is shown without labels for the others", () => {
  process.env.FSSAI_NUMBER = VALUES.FSSAI_NUMBER;
  for (const html of [contact(), footer()]) {
    assert.match(html, /FSSAI number/);
    assert.doesNotMatch(html, /Legal name|GSTIN|Grievance/);
  }
});

test("a badly written value is not shown, and the warning names only the variable", () => {
  const bad: [string, string][] = [
    ["FSSAI_NUMBER", "1234567890123"],
    ["FSSAI_NUMBER", "123456789012345"],
    ["FSSAI_NUMBER", "1234567890123A"],
    ["FSSAI_NUMBER", "1234-5678-901234"],
    ["GSTIN", "02ABCDE1234F1ZD"], // wrong check character
    ["GSTIN", "02ABCDE1234F1Z"],
    ["GSTIN", "02ABCDE1234F1AC"],
    ["GSTIN", "02 ABCDE1234F1ZC"],
    ["BUSINESS_LEGAL_NAME", "x".repeat(201)],
    ["GRIEVANCE_NAME", "x".repeat(201)],
    ["GRIEVANCE_EMAIL", "not-an-email"],
    ["GRIEVANCE_EMAIL", "a@example.test?subject=x"],
    ["GRIEVANCE_PHONE", "1234567"],
    ["GRIEVANCE_PHONE", "call 9000000000"],
    ["GRIEVANCE_PHONE", "9".repeat(16)],
  ];
  for (const [name, value] of bad) {
    warnings = [];
    const details = with_({ [name]: value });
    assert.deepEqual(businessLines(details), [], value);
    assert.equal(details.grievance, undefined);
    assert.deepEqual(warnings, [`[BUSINESS_DETAILS] ${name} is not valid, so it is not shown.`], value);
  }
});

test("a GSTIN's last character is checked, in any letter case", () => {
  assert.equal(with_({ GSTIN: "02abcde1234f1zc" }).gstin, "02ABCDE1234F1ZC");
  // Widely published sample numbers.
  for (const sample of ["27AAPFU0939F1ZV", "29AAGCB7383J1Z4"]) {
    assert.equal(gstinCheckCharacter(sample), sample[14]);
  }
});

test("a grievance contact needs a name and a good email or phone", () => {
  const { GRIEVANCE_NAME, GRIEVANCE_EMAIL, GRIEVANCE_PHONE } = VALUES;
  assert.equal(with_({ GRIEVANCE_NAME }).grievance, undefined);
  assert.equal(with_({ GRIEVANCE_EMAIL, GRIEVANCE_PHONE }).grievance, undefined);
  assert.deepEqual(with_({ GRIEVANCE_NAME, GRIEVANCE_EMAIL }).grievance, {
    name: GRIEVANCE_NAME,
    email: GRIEVANCE_EMAIL,
    phone: undefined,
  });
  assert.equal(with_({ GRIEVANCE_NAME, GRIEVANCE_PHONE }).grievance?.phone, GRIEVANCE_PHONE);
  assert.equal(with_({ GRIEVANCE_NAME, GRIEVANCE_EMAIL: "bad", GRIEVANCE_PHONE }).grievance?.email, undefined);
});
