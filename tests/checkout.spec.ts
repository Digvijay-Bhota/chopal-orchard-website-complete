import { test, expect, Page } from "@playwright/test";

// Runs the real page in a real browser. The server APIs and Razorpay are
// stubbed, so no database is needed and no payment can happen.

const product = {
  id: "p1",
  slug: "test-apple",
  name: "Test Apple",
  tagline: "Test only",
  description: "Test only",
  pricePerKg: 100,
  comparePrice: null,
  stockKg: 100,
  isAvailable: true,
  isPreOrder: false,
  preOrderOpens: null,
  preOrderCloses: null,
  harvestStart: null,
  harvestEnd: null,
  images: [],
};

async function stub(page: Page, products: object[] = [product]) {
  const sent: any[] = [];
  await page.route("https://checkout.razorpay.com/**", (route) => route.abort());
  await page.route("**/api/weather", (route) => route.fulfill({ status: 503, json: {} }));
  await page.route("**/api/products", (route) => route.fulfill({ json: products }));
  await page.route("**/api/payment/create-order", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      json: { razorpayOrderId: "order_test", dbOrderId: "db_test", amount: 100000, keyId: "rzp_test_fake" },
    });
  });
  await page.addInitScript(() => {
    (window as any).Razorpay = class {
      constructor(private options: any) {}
      on() {}
      open() {
        this.options.handler({
          razorpay_order_id: "order_test",
          razorpay_payment_id: "pay_test",
          razorpay_signature: "00",
        });
      }
    };
  });
  return sent;
}

async function fillDetails(page: Page) {
  await page.getByLabel("Full name", { exact: true }).first().fill("Test Buyer");
  const form = page.locator("#checkout");
  await form.getByLabel("Email").fill("buyer@example.com");
  await form.getByLabel("Phone").fill("9000000000");
  await form.getByLabel("Address").fill("1 Test Road");
  await form.getByLabel("City").fill("Testville");
  await form.getByLabel("State").fill("Test State");
  await form.getByLabel("Pincode (6 digits)").fill("110001");
}

test("choose a box, enter the address, pay", async ({ page }) => {
  const sent = await stub(page);
  await page.route("**/api/payment/verify", (route) =>
    route.fulfill({ json: { success: true, orderId: "db_test" } })
  );
  await page.route("**/api/orders/db_test", (route) => route.fulfill({ status: 404, json: {} }));

  await page.goto("/");
  await expect(page.locator("#checkout")).toHaveCount(0);
  await page.getByRole("button", { name: /10 kg box/ }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: "Pay ₹1,000" }).click();

  await expect(page).toHaveURL(/\/checkout\/success\?orderId=db_test/);
  expect(sent[0]).toMatchObject({ productSlug: "test-apple", quantityKg: 10 });
  expect(sent[0].shippingPincode).toBe("110001");
});

test("a failed verification shows a message on the page", async ({ page }) => {
  await stub(page);
  await page.route("**/api/payment/verify", (route) =>
    route.fulfill({ status: 500, json: { success: false, error: "We could not verify your payment." } })
  );
  let dialogs = 0;
  page.on("dialog", (dialog) => {
    dialogs += 1;
    dialog.dismiss();
  });

  await page.goto("/");
  await page.getByRole("button", { name: /5 kg box/ }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: "Pay ₹500" }).click();

  await expect(page.locator("#checkout").getByRole("alert")).toContainText("could not verify");
  expect(dialogs).toBe(0);
  // The money may already be taken, so paying again must stay blocked.
  await expect(page.getByRole("button", { name: "Confirming payment" })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Check my order" })).toHaveAttribute(
    "href",
    "/checkout/success?orderId=db_test"
  );
});

test("a success after a failed try clears the failure message", async ({ page }) => {
  await stub(page);
  // Razorpay lets the buyer retry inside its window: fail once, then succeed.
  await page.addInitScript(() => {
    (window as any).Razorpay = class {
      private failed = (_: unknown) => {};
      constructor(private options: any) {}
      on(_: string, listener: (response: unknown) => void) {
        this.failed = listener;
      }
      open() {
        this.failed({ error: { description: "Card declined" } });
        setTimeout(() => this.options.handler({ razorpay_order_id: "order_test" }), 100);
      }
    };
  });
  await page.route("**/api/payment/verify", () => {});

  await page.goto("/");
  await page.getByRole("button", { name: /5 kg box/ }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: "Pay ₹500" }).click();

  await expect(page.getByRole("button", { name: "Confirming payment" })).toBeDisabled();
  await expect(page.getByText("Card declined")).toHaveCount(0);
});

test("pay stays disabled while the payment is being confirmed", async ({ page }) => {
  await stub(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/payment/verify", async (route) => {
    await held;
    await route.fulfill({ json: { success: true, orderId: "db_test" } });
  });
  await page.route("**/api/orders/db_test", (route) => route.fulfill({ status: 404, json: {} }));

  await page.goto("/");
  await page.getByRole("button", { name: /5 kg box/ }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: "Pay ₹500" }).click();

  await expect(page.getByRole("button", { name: "Confirming payment" })).toBeDisabled();
  release();
  await expect(page).toHaveURL(/\/checkout\/success/);
});

test("outside the harvest the season is closed", async ({ page }) => {
  await stub(page, [{ ...product, harvestStart: "2020-08-01", harvestEnd: "2020-10-01" }]);
  await page.goto("/");
  await expect(page.locator("#our-apples").getByText("Season closed")).toBeVisible();
  await expect(page.getByRole("button", { name: /kg box/ })).toHaveCount(0);
});
