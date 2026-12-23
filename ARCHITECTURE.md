# 🏔️ Chopal Apple Orchard — System Architecture

## Overview

One Next.js 16 (App Router) application, deployed on Vercel. Data is stored in
PostgreSQL (Supabase) through Prisma, payments go through Razorpay, and
administrators sign in with NextAuth.

```
Browser (shop, forms, admin)
        │
Next.js on Vercel
  ├─ Pages and components
  ├─ API route handlers (app/api)
  └─ Proxy (admin-only /admin pages)
        │
  ├─ PostgreSQL via Prisma ── products, batches, orders, bookings, stays, enquiries, reviews, users
  ├─ Razorpay ─────────────── payments and webhook
  ├─ Resend ───────────────── order emails and owner alerts
  ├─ Upstash Redis ────────── rate limiting (optional)
  └─ OpenWeatherMap ───────── weather line, cached 10 minutes in the database
```

Admin APIs also check for a signed-in administrator on the server.

Every response carries the security headers set in `next.config.ts`. Its
Content-Security-Policy lets the browser run and call only this site and
Razorpay; images may come from any `https://` address.

---

## Data Flow: Order Placement

```
1. Customer chooses 5 kg or 10 kg boxes and enters delivery details
2. POST /api/payment/create-order checks the product, season and stock,
   creates a PENDING order that holds the stock for 15 minutes,
   and creates the Razorpay order
3. Customer pays in Razorpay Checkout
4. /api/payment/verify (browser) and /api/payment/webhook (Razorpay) confirm
   the payment; whichever arrives first records it
5. Stock is taken and the order becomes PROCESSING. If it cannot be fulfilled
   it is cancelled and marked "refund required" (see below)
6. After the response, the buyer gets a confirmation and the owner an alert.
   Money that needs refunding (no stock, or a second payment) alerts the owner
7. Customer follows the order at /track with order number and phone.
   The page after payment (GET /api/orders/[id]) shows only the order number,
   status, items, amounts and delivery date. Name, address, phone, email and
   tracking need the order's phone number (POST /api/orders/[id]/details),
   which shares the per-order guess limit with /track and reviews
```

---

## Data Flow: Cancelling and Refunds

Refunds are made by hand in Razorpay. The site only records them: it never calls
Razorpay for this.

```
1. Admin cancels a paid order that has not left (POST
   /api/admin/orders/[id]/cancel). In one transaction, under the order's row
   lock, it becomes CANCELLED and "refund required", and its apples go back in
   stock if asked
2. Admin records a refund with its reference (POST
   /api/admin/orders/[id]/refund). order_refunds holds one row per refund, with
   a reference used only once. When the rows reach the order total, the order
   becomes REFUNDED. A second payment's refund is marked as extra and leaves the
   order as it is
3. Sales totals are paid order totals less their part refunds
```

The `order_refunds` table comes from `prisma/sql/003_order_refunds.sql`. Orders
are read without it, so only recording a refund needs it.

---

## Data Flow: Batch Traceability Lookup

```
1. Admin records a batch (code, product, harvest and packing details)
2. Customer enters the batch code in "Trace your box"
3. GET /api/traceability looks the code up with Prisma
4. The page shows the product, harvest date, tree block, farmer notes,
   photos and whether the batch is marked verified
```

---

## Data Flow: Wholesale Enquiries and Tour Bookings

```
1. Visitor fills in the form on the home page
2. POST /api/b2b or /api/bookings validates it and saves it.
   A visit date cannot be before today in India, and a day holds 10 guests
   across bookings that are not cancelled (counted under a per-date lock,
   also when an admin reopens a cancelled booking)
3. The owner is emailed to call the person. Nothing is sent to the visitor and
   nothing is charged
4. Admin lists, filters and updates it, and calls or messages the person
```

`VISIT_REQUESTS_PAUSED` and `WHOLESALE_ENQUIRIES_PAUSED` pause either form: the
API answers 503 before doing anything else, and the home page shows a WhatsApp
link instead (from the next deploy, as the page is built then).

---

## Data Flow: Farm Stay Requests

Closed unless `FARM_STAY_OPEN=true`: the API answers 503 before doing anything
else, and the home page only says what is planned (the page is built at deploy,
so redeploy after changing the setting). Admin works either way.

```
1. Visitor picks a private room (2 to 3 people) or beds in the hall (up to 10),
   a check-in date and 1 to 3 nights, all from 1 September to 30 November
2. POST /api/farm-stays validates it. In one transaction, under one lock for all
   farm stays, it reads the requested and confirmed stays that share a night,
   checks every night (2 rooms, 10 hall places) and saves it
3. The owner is emailed. Nothing is sent to the visitor and nothing is charged
4. At /admin/stays the owner confirms or declines it, or later cancels it.
   Declined and cancelled requests hold nothing; reopening one checks again
```

The `farm_stay_requests` table comes from `prisma/sql/004_farm_stay_requests.sql`.
Without it the admin list says so, the dashboard counts none and the API refuses
requests.

---

## Data Flow: Email

```
1. A paid order (verify route or webhook), a status change to shipped or
   delivered, a visit request, a stay request or a wholesale enquiry is saved
   and answered
2. Then (next/server after()) each email is written to notification_logs as
   PENDING. Its id is made from what it is about, such as owner-order:<orderId>,
   so the same email cannot be sent twice
3. It is sent through Resend with a 10 second limit and an idempotency key, and
   the row becomes SENT or FAILED. A failed email never fails the order or request
4. /admin/emails lists failed ones, and ones still PENDING after 10 minutes
   (not known if sent), with a "Send again" button
5. Daily, Vercel cron calls GET /api/cron/email-log with CRON_SECRET. Rows older
   than 90 days lose their address, subject and text. The row and its id stay,
   so the email is still not sent twice; it is no longer listed or sent again
```

---

## Data Flow: Customer Reviews

```
1. On a product page the buyer gives a rating, the text, and the order number
   and phone used for the order
2. POST /api/reviews checks that the order is paid, not cancelled or refunded,
   and holds that apple. The review is saved as verified and not on the site.
   Its id is made from the order and product, so each pair gets one review
3. Admin approves, hides or deletes it at /admin/reviews
4. The product page shows approved reviews only, with no name or order details
```

---

## Technology Stack Summary

| Layer         | Technology                  | Purpose                          |
| ------------- | --------------------------- | -------------------------------- |
| **Frontend**  | Next.js 16 (App Router)     | Pages and API route handlers     |
| **Styling**   | Tailwind CSS                | Utility-first, orchard palette   |
| **Icons**     | Lucide                      | Interface icons                  |
| **ORM**       | Prisma                      | Type-safe database operations    |
| **Database**  | Supabase PostgreSQL         | Primary data store               |
| **Cache**     | Upstash Redis               | Rate limiting                    |
| **Payments**  | Razorpay                    | Online payment                   |
| **Email**     | Resend                      | Order emails and owner alerts    |
| **Weather**   | OpenWeatherMap              | Current weather in Chopal        |
| **Auth**      | NextAuth.js (email, password) | Admin sign-in                  |
| **Analytics** | Vercel Analytics, Speed Insights | Traffic and performance     |
| **Deploy**    | GitHub → Vercel             | `main` deploys automatically     |

---

## Environment Variables

See [README.md](README.md#2-environment-setup).
