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
- [ ] **Apply `prisma/sql/004_farm_stay_requests.sql`** in the SQL editor, any
      time before setting `FARM_STAY_OPEN=true` ("Farm stays"). It adds the
      table for stay requests. The site works without it.
      *Check:* the query at the end of the file returns two rows.
- [ ] **Compare the live database with `prisma/schema.prisma`**, including the
      `notification_logs` table. With the live `DATABASE_URL` and `DIRECT_URL`
      in the shell, run this (it only reads):
      `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`
      *Check:* it prints `-- This is an empty migration.` (Without 004 it lists
      `farm_stay_requests` and its two types.) If not, review the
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
- [ ] **Optional settings,** each explained where it says: `BUSINESS_LEGAL_NAME`,
      `FSSAI_NUMBER`, `GSTIN`, `GRIEVANCE_NAME`, `GRIEVANCE_EMAIL` and
      `GRIEVANCE_PHONE` (step 8); `VISIT_REQUESTS_PAUSED` and
      `WHOLESALE_ENQUIRIES_PAUSED` ("Pausing sales"); `FARM_STAY_OPEN` ("Farm
      stays").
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
- [ ] **Visit price** and daily guest limit in `lib/tour.ts`; farm stay prices,
      rooms, hall places, nights and season in `lib/farmStay.ts`; phone, address
      and social links in `lib/site.ts`. The words on the home page are in
      `components/FarmStay.tsx`.
- [ ] **Remove sample and test data.** Orders, visit requests, stay requests,
      wholesale enquiries, reviews, email log rows and batches are removed with a
      script on your computer; products are removed in admin.
  1. **Back up** the database.
  2. Set `DATABASE_URL` in the shell to the live database and **list**. Choose
     the day: everything made before it (from midnight in India) is listed, and
     today is the latest you can give. This changes nothing.

         npm run clean:test-data -- --before YYYY-MM-DD

  3. **Check** the database host and name it prints (and, on the Supabase
     pooler, the project id, which is in your dashboard's address), and every
     row. It cannot tell test data from real.
     - `--only orders,visits,stays,enquiries,reviews,emails` takes some of these
       only.
     - A harvest batch is removed only when named: `--batch CODE`, once for
       each. It is not held to the day. `--only batches` takes named ones alone.
     - Paid orders are listed apart and kept. `--include-paid` deletes them and
       their refund records too: only if every one was a test payment.
     - An order still waiting for payment is never deleted.
     - Email log rows are listed with the rest, including those about orders you
       keep. Without its row, an email can be sent again if the same thing
       happens again (a repeated payment notice, say). Leave `emails` out of
       `--only` to keep them.
  4. Run the same command with `--confirm-delete` added. It lists again, then
     deletes those rows. Stock is not changed: correct it in admin.

     *Check:* the admin lists and dashboard show nothing made up.

## 8. Legal (for the owner to confirm with a professional)

These are things to check, not legal advice.

- [ ] FSSAI registration or licence for selling food, and where to show its
      number. Set `FSSAI_NUMBER` (14 digits) to show it in the footer and on the
      contact page.
- [ ] GST: whether to register, charge tax and issue invoices. The site adds no
      tax and makes no invoice, only a packing slip. `GSTIN` shows your number in
      the same two places; it does not add tax.
- [ ] Before opening farm stays: what registration or permission is needed to
      take paying guests in your home (a homestay), and any rules that come with
      it.
- [ ] Business identity and grievance contact that Indian e-commerce rules ask
      sites to show (legal name, address, a grievance officer). The address is on
      the site. Set `BUSINESS_LEGAL_NAME` for the footer and contact page, and
      `GRIEVANCE_NAME` with `GRIEVANCE_EMAIL` or `GRIEVANCE_PHONE` (or both) for
      the contact page. Redeploy, then open both pages: nothing is shown for a
      setting that is empty or badly written, and the build log names the latter
      (`[BUSINESS_DETAILS]`).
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
      the review in admin. If farm stays are open, send a stay request and
      decline it in admin.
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
wholesale enquiries and WhatsApp messages stay open.

To pause the forms, set `VISIT_REQUESTS_PAUSED` or `WHOLESALE_ENQUIRIES_PAUSED`
to `true` in Vercel and **redeploy**: nothing changes until then. The home page
keeps the section, with a WhatsApp link in place of the form, and the server
refuses new requests. Bookings already made can still be managed in admin. To
open again, remove the setting (or set `false`) and redeploy. Any other value
also pauses. The admin has no switch for this.

## Farm stays

Stay requests are closed until you open them. Nothing is paid online: you
confirm each request in admin and agree the price with the guest.

**To open:** check step 8, apply `prisma/sql/004_farm_stay_requests.sql`, set
`FARM_STAY_OPEN` to `true` in Vercel and **redeploy**. The home page is built
then, so without a redeploy it does not change. *Check:* the home page shows the
stay form; a test request reaches `OWNER_ALERT_EMAIL` and `/admin/stays`, where
you can decline it.

**To close:** remove the setting (or set `false`) and redeploy. Any value other
than `true` is closed. Requests already made can still be managed in admin.

**Answering:** a new request holds its room or hall places until you answer, so
decline the ones you cannot take, including ones that look made up. Confirmed
stays hold their places too; declined and cancelled ones do not. A declined or
cancelled request can be reopened if there is still room. The guest gets no
email: call or message them. The site takes at most two private rooms and ten
people in the hall on any night. It does not know about stays you arrange by
phone or WhatsApp: to hold their places, send the form for them and confirm it.
