# 🍎 Chopal Apple Orchard

An online shop and admin panel for an apple orchard in Chopal, Shimla, Himachal Pradesh.

**Live demo:** https://chopal-orchard-website-complete.vercel.app (payments run in Razorpay test mode, so no real money moves)

## ✨ What it does

**Customers**
- Buy apples in 5 kg or 10 kg boxes and pay online with Razorpay
- See the delivery charge for your pincode before paying
- Track an order with the order number and phone number
- Trace a box back to its harvest batch
- Request an orchard visit or send a wholesale enquiry

**Owner (admin)**
- Dashboard with sales, orders to ship and low stock
- Order search, filters, status updates, packing slips and CSV export
- Manage products, stock, harvest batches, visits and enquiries

## 🧠 Engineering highlights

- **Payments are verified on the server.** Razorpay signatures are checked before an order is marked paid.
- **Delivery is priced on the server.** The charge comes from the pincode, never from the browser.
- **Repeat webhooks are safe.** Only a pending order can be claimed as paid, so a second delivery of the same event changes nothing.
- **No overselling.** Stock is held for 15 minutes during checkout and reduced only after payment.
- **Private data stays private.** Admin pages and admin APIs require an admin login, and order search text is kept out of URLs.
- **Testable without accounts.** Browser tests run against an in-memory fake database.

## 🛠️ Built with

Next.js (App Router), TypeScript, Tailwind CSS, Prisma, PostgreSQL (Supabase), NextAuth, Razorpay, Playwright.

## 📁 Project Structure

```
app/
├── page.tsx              # Home: shop, delivery steps, orchard, visit and wholesale forms
├── apples/[slug]/        # One page per apple, with metadata and JSON-LD
├── checkout/             # Checkout and order success pages
├── track/                # Order tracking by order number and phone
├── contact/ privacy/ refund/ shipping/ terms/
├── admin/                # Dashboard, orders (with packing slip), products, batches,
│                         # tour bookings, wholesale enquiries, reviews, emails, login
├── api/                  # Route handlers (shop, payment, admin)
├── layout.tsx, metadata.ts, sitemap.ts, robots.ts
components/               # Page sections; shop/ and admin/ subfolders
lib/                      # Database, orders, payments, validation, email
prisma/                   # schema.prisma, seed.ts, sql/
tests/                    # Playwright browser tests
unit/                     # Unit tests
proxy.ts                  # Admin-only access to /admin pages
next.config.ts            # Security headers
tailwind.config.ts        # Colour palette
vercel.json               # Only main deploys automatically
```

## 🚀 Quick Start

### 1. Clone & Install

Needs Node.js 20.9 or newer.

```bash
git clone https://github.com/Digvijay-Bhota/chopal-orchard-website-complete.git
cd chopal-orchard-website-complete
npm install
```

### 2. Environment Setup

Create `.env.local`:

```env
# ── Database ──
DATABASE_URL="postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres"
DIRECT_URL="postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres"

# ── Redis (Upstash, optional) ──
UPSTASH_REDIS_REST_URL="https://[name].upstash.io"
UPSTASH_REDIS_REST_TOKEN="..."

# ── Razorpay ──
RAZORPAY_KEY_ID="rzp_test_..."
RAZORPAY_KEY_SECRET="..."
RAZORPAY_WEBHOOK_SECRET="..."

# ── Resend (order emails and owner alerts) ──
RESEND_API_KEY="re_..."
EMAIL_FROM="Your Shop <orders@your-domain>"
OWNER_ALERT_EMAIL="you@your-domain"

# ── Weather ──
OPENWEATHERMAP_API_KEY="..."

# ── Auth ──
NEXTAUTH_URL="https://chopalorchard.com"
NEXTAUTH_SECRET="..."
```

`EMAIL_FROM` must be a sender on a domain verified in Resend. Without it
customers will not receive email.

`OWNER_ALERT_EMAIL` gets an email for each paid order (also when money needs
refunding), visit request and wholesale enquiry. Emails that fail, including
when `RESEND_API_KEY` or `OWNER_ALERT_EMAIL` is missing, are listed at
`/admin/emails` to send again.

Apples sell in 5 kg and 10 kg boxes. `MAX_ORDER_KG` (default 50) limits one online order.

Create the admin login with `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters)
set, then `npm run db:seed`.

SQL changes for existing databases are in `prisma/sql/`; apply them by hand
before deploying the code that needs them.

### 3. Database Setup

```bash
# Generate Prisma client
npm run db:generate

# Push schema to Supabase
npm run db:push

# Create or reset the admin login (see ADMIN_EMAIL above)
npm run db:seed
```

### 4. Run Development Server

```bash
npm run dev
# → http://localhost:3000
```

### 5. Build for Production

```bash
npm run build
npm start
```

### 6. Checks

```bash
npm run typecheck
npm test                         # unit tests
npx playwright install chromium  # once
npm run build && npm run test:e2e
```

The browser tests need no database or accounts: their server loads
`tests/fake-prisma.cjs`, which holds made-up records in memory, and
`tests/fake-network.cjs`, which answers for Razorpay and refuses other calls out.

GitHub Actions runs the same checks on every pull request and on pushes to
`main` (`.github/workflows/ci.yml`), using made-up values and no secrets.

## 🌐 Deployment (Vercel + Supabase)

### Vercel Setup

1. **Connect Repository** in the Vercel dashboard. Pushes to `main` deploy to
   production; other branches are not deployed (see `vercel.json`).

2. **Configure Environment Variables**
   - Go to Vercel Dashboard → Project Settings → Environment Variables
   - Add all variables from `.env.local`

3. **Analytics** (optional): Vercel Analytics and Speed Insights

### Supabase Setup

1. Create new project at [supabase.com](https://supabase.com)
2. Copy connection string for `DATABASE_URL`
3. Enable Row Level Security (RLS) on all tables
4. Set up database backups

### Redis (Upstash, optional)

1. Create Redis database at [upstash.com](https://upstash.com)
2. Copy the REST URL and token. They are used for rate limiting.

### Photos

Add product and batch photos in the admin as `https://` links. Cloudinary and
Unsplash links are requested at a smaller size.

### Security headers

`next.config.ts` sends them on every page, including a Content-Security-Policy.
A new outside script, frame or API called from the browser has to be added there,
or the browser blocks it. Photos may come from any `https://` address.

### Razorpay Setup

1. Create account at [razorpay.com](https://razorpay.com)
2. Generate API keys (Test → Live)
3. Configure webhook URL: `https://chopalorchard.com/api/payment/webhook`
   (events `payment.captured` and `order.paid`)
4. Enable UPI, Cards, NetBanking

### Domain & SSL

1. Purchase domain: `chopalorchard.com`
2. Add to Vercel project
3. Configure DNS (CNAME → cname.vercel-dns.com)
4. Auto-SSL via Vercel

## 📷 Photo credits

Orchard photos from Wikimedia Commons:

- [Apple orchards in Kotgarh](https://commons.wikimedia.org/wiki/File:Apple_orchards_in_Kotgarh_(21487239943).jpg) by Ashish Gupta, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)
- [Apple tree loaded](https://commons.wikimedia.org/wiki/File:Apple_tree_loaded.jpg) by Hiteshsamm, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## 📝 License

Proprietary — Chopal Apple Orchard. All rights reserved. Photos keep the licences listed above.
