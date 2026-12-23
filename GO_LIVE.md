# Going live

Do these before taking real orders. Legal registrations (step 8) can take
weeks, so start them first.

## 1. Database (Supabase)

- [ ] **Back up**, and make sure you know how to restore.
      *Check:* a recent backup is listed in Supabase, or you have your own dump.
- [ ] **Apply `prisma/sql/001_stock_holds_and_refunds.sql`** in the SQL editor,
      if not done. The code needs its columns. The files in `prisma/sql` are not
      applied automatically.
      *Check:* this returns three rows:
      `select column_name from information_schema.columns where table_name = 'orders' and column_name in ('holdExpiresAt', 'refundRequired', 'refundReason');`
- [ ] **Apply `prisma/sql/003_order_refunds.sql`** in the SQL editor, before
      merging the code that uses it. It adds the table that refunds are recorded
      in. Until then the site works, but recording a refund is refused.
      *Check:* the query at the end of the file returns two rows.
- [ ] **Compare the live database with `prisma/schema.prisma`**, including the
      `notification_logs` table. With the live `DATABASE_URL` and `DIRECT_URL`
      in the shell, run this (it only reads):
      `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`
      *Check:* it prints `-- This is an empty migration.` If not, review the
      SQL before applying any of it. Do not run `db:push` or `db:migrate`
      against live data without doing so.
- [ ] **Connection addresses:** `DATABASE_URL` is the pooler address with
      `pgbouncer=true`; `DIRECT_URL` is the direct one.
      *Check:* after deploying, the shop loads and the logs have no
      "prepared statement" errors.
- [ ] **Close the public Supabase API.** The app does not use it. Apply
      `prisma/sql/002_row_level_security.sql` in the SQL editor: it turns on row
      level security on every table, with no policies. First run its "before"
      check: the role in `DATABASE_URL` must own each table or bypass row level
      security, or the site will see no rows. To undo, run the statement at the
      end of the file. You can switch the Data API off as well.
      *Check:* the two "after" queries in the file return no rows, Supabase's
      security advisor shows no errors, and once a test order exists this
      returns no rows:
      `curl "https://<project>.supabase.co/rest/v1/orders?select=id&limit=1" -H "apikey: <anon key>"`
      Then check the shop and admin still work.

## 2. Hosting (Vercel)

- [ ] **Set for Production:** `DATABASE_URL`, `DIRECT_URL`, `NEXTAUTH_SECRET`,
      `NEXTAUTH_URL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
      `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`,
      `OWNER_ALERT_EMAIL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`,
      `CRON_SECRET`.
      Optional: `OPENWEATHERMAP_API_KEY`, `MAX_ORDER_KG`
      (see `.env.example`). Redeploy after changing any.
- [ ] **`NEXTAUTH_SECRET`** is long and random (`openssl rand -base64 32`), and
      not used anywhere else.
- [ ] **`CRON_SECRET`** is another such value (`openssl rand -base64 32`). Set it
      for Production and redeploy. Once a day, at 21:30 UTC (3:00 am in India;
      some plans run it any time in that hour), `vercel.json` has Vercel remove
      the address, subject and text from email log rows older than 90 days.
      Without the secret nothing is removed, though the privacy page says it is.
      A failed email that old can no longer be sent again.
      *Check:* the Cron Jobs page in the Vercel project settings lists
      `/api/cron/email-log`; after a run (or press **Run**), its log shows
      status 200.
- [ ] **Domain:** `NEXTAUTH_URL` is the real `https://` address, and `SITE_URL`
      in `lib/site.ts` (now `https://chopalorchard.com`) is the same domain.
      *Check:* admin sign-in works; `/sitemap.xml` and the "Open in admin" link
      in an alert email show your domain.
- [ ] **Analytics:** turn on Web Analytics and Speed Insights.
      *Check:* a visit appears in the dashboard.
- [ ] **Plan:** check that your Vercel plan allows a commercial site.

## 3. Payments (Razorpay)

- [ ] **Activate the account** (KYC and settlement bank account).
- [ ] **Use live keys** in `RAZORPAY_KEY_ID` (starts `rzp_live_`) and
      `RAZORPAY_KEY_SECRET`. *Check:* the payment window shows no test mode label.
- [ ] **Add the live webhook** `https://<your domain>/api/payment/webhook` with
      events `payment.captured` and `order.paid`, and its own secret in
      `RAZORPAY_WEBHOOK_SECRET`. *Check:* after the payment below, Razorpay
      shows the webhook delivered with status 200.
- [ ] **Set payment capture to automatic.** An order is not confirmed until the
      money is captured.
- [ ] **Make one real order** (one 5 kg box; you may lower its price for the
      test). Then cancel it in admin with the apples put back, refund it in
      Razorpay and record the refund.
      *Check:* the order was paid and stock went down by 5 kg, both emails
      arrived, the refund shows in Razorpay, and the order now says "Refunded"
      with stock back. Put the price and stock back.
- [ ] **Know how refunds work.** You make every refund by hand in the Razorpay
      dashboard. The site moves no money, does not hear about refunds and does
      not email the buyer about them: you only record them in admin.
  - Order by order: refund in Razorpay first, copy the refund ID (`rfnd_…`;
    for money sent another way, the bank or UPI reference), then open the order
    in admin and use **Record a refund**. A record cannot be edited or removed
    there.
  - **Cancelling** (a buyer cancels before the box leaves): press **Cancel
    order**, tick "put the apples back in stock" only if the box never left,
    then refund and record. Tell the buyer yourself. The order leaves sales and
    the to-ship list, and shows as "refund required" until the total is recorded.
  - **Damaged fruit:** refund the share in Razorpay and record that amount. It
    comes off sales. The order becomes "Refunded" once the whole total is
    recorded. An unsent order must be cancelled before a full refund.
  - **Paid twice:** refund the second payment only, then record it and choose
    "The second payment". The order itself stays as it is.
  - **Paid without stock:** the order is already cancelled. Refund and record it.
  - A refund you made before this and only noted on the order can be recorded
    the same way.

## 4. Email (Resend)

- [ ] **Verify your domain** in Resend and set `EMAIL_FROM` to a sender on it.
- [ ] **Set `OWNER_ALERT_EMAIL`** to an inbox you read every day.
      *Check:* the test order, a test visit request and a test wholesale enquiry
      each reach that inbox, the buyer gets the confirmation, and
      `/admin/emails` says "No emails need attention". "Sent" means Resend took
      it, so look at Resend's log for bounces too.

## 5. Rate limits (Upstash)

- [ ] **Create a Redis database** and set both `UPSTASH_` variables. Without it,
      or when it cannot be reached, each server counts on its own and forgets on
      restart, which slows abuse but is not a real limit.
      *Check:* after placing a test request, keys starting `rl:` appear in
      Upstash (they expire within an hour).

## 6. Admin account

- [ ] **Create it** against the live database, with a password of 12 or more
      characters that you use nowhere else:

      read -r ADMIN_EMAIL; read -rs ADMIN_PASSWORD
      export ADMIN_EMAIL ADMIN_PASSWORD
      npm run db:seed
      unset ADMIN_PASSWORD

      *Check:* you can sign in at `/admin/login`.
- [ ] **To change the password**, run the same again with the same email. A new
      email adds a second admin and leaves the old one. Sessions already signed
      in stay signed in; changing `NEXTAUTH_SECRET` signs everyone out.

## 7. What the shop says and sells

- [ ] **Products:** real prices, stock, harvest and pre-order dates, photos and
      descriptions. *Check:* open each apple's page.
- [ ] **Delivery** areas and charges in `lib/delivery.ts`. *Check:* try a pincode
      inside and outside the area at checkout.
- [ ] **Visit price** and daily guest limit in `lib/tour.ts`; farm stay prices in
      `components/FarmStay.tsx`; phone, address and social links in `lib/site.ts`.
- [ ] **Remove sample and test data:** products, batches, orders, visit requests,
      enquiries, reviews and email log rows. Admin can delete only reviews and
      unused products, so do the rest in the database, after a backup.
      *Check:* the admin lists and dashboard show nothing made up.

## 8. Legal (for the owner to confirm with a professional)

These are things to check, not legal advice.

- [ ] FSSAI registration or licence for selling food, and where to show its number.
- [ ] GST: whether to register, charge tax and issue invoices. The site adds no
      tax and makes no invoice, only a packing slip.
- [ ] Business identity and grievance contact that Indian e-commerce rules ask
      sites to show (legal name, address, a grievance officer). The site does not
      show all of these now.
- [ ] Review the privacy, terms, shipping, refund and contact pages, including the
      refund time limits, the courts named in the terms and data protection
      duties. These pages are left out of the sitemap; add them once approved.

## 9. Repository

- [ ] **Protect `main`:** require a pull request and the CI check "Typecheck,
      unit tests, build and browser tests". *Check:* a pull request shows it as
      required.
- [ ] **Disconnect Netlify and CircleCI** if they are connected and not used.
- [ ] Update the README line that says the site takes test payments only.

## 10. After deploying

Try on a real phone, on mobile data:

- [ ] Home page, photos, menu, an apple's page and saving an apple.
- [ ] Checkout with a UPI app, the success page (and "Show delivery details" with
      the order's phone number), then Track my order.
- [ ] Closing the payment window and trying again.
- [ ] Sending a visit request, a wholesale enquiry and a review, then approving
      the review in admin.
- [ ] Every WhatsApp and phone link.

In the first days, each day:

- [ ] Match captured payments in the Razorpay dashboard with paid orders in admin,
      and look for failed webhooks.
- [ ] Check `/admin/emails`.
- [ ] Check orders marked "refund required".

## Pausing sales

In `/admin/products`, press **Turn off** on each product. The shop shows "Not
available" and no new payment can start. A payment window already open can still
be paid for up to 15 minutes, so check for late orders. Visit requests,
wholesale enquiries and WhatsApp messages stay open; the admin has no switch for
them.
