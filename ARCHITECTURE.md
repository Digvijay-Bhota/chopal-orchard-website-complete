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
  ├─ PostgreSQL via Prisma ── products, batches, orders, bookings, enquiries, reviews, users
  ├─ Razorpay ─────────────── payments and webhook
  ├─ Resend ───────────────── order emails
  ├─ Upstash Redis ────────── rate limiting (optional)
  ├─ OpenWeatherMap ───────── weather line, cached 10 minutes in the database
  └─ SendGrid / Twilio ────── admin notifications API only (optional)
```

Admin APIs also check for a signed-in administrator on the server.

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
   it is cancelled and marked "refund required" (refunds are made by hand)
6. A confirmation email is sent through Resend
7. Customer follows the order at /track with order number and phone
```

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
3. Admin lists, filters and updates it, and calls or messages the person
   (nothing is sent or charged automatically)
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
| **Email**     | Resend                      | Order emails                     |
| **Weather**   | OpenWeatherMap              | Current weather in Chopal        |
| **Auth**      | NextAuth.js (email, password) | Admin sign-in                  |
| **Analytics** | Vercel Analytics, Speed Insights | Traffic and performance     |
| **Deploy**    | GitHub → Vercel             | `main` deploys automatically     |

---

## Environment Variables

See [README.md](README.md#2-environment-setup).
